"""G5 Commercial Integration tests: all 8 subscription combinations, cancellations, and grant revocation."""
from __future__ import annotations

import itertools
import json
import tempfile
import time
import unittest
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.platform.billing import sign_test_webhook
from backend.app.platform.config import Settings
from backend.app.platform.db import Base
from backend.app.platform.models import Membership, Tenant, User
from backend.app.platform.security import hash_password


class G5CommercialTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        root = Path(self.tmp.name)
        self.settings = Settings(
            app_env="local",
            database_url=f"sqlite:///{(root / 'g5.db').as_posix()}",
            local_storage_path=root / "storage",
            stripe_webhook_secret="whsec_g5_test",
        )
        self.app = create_app(self.settings)
        Base.metadata.create_all(self.app.state.engine)
        self.client = TestClient(self.app)
        self.t1 = str(uuid.uuid4())
        self.u1 = str(uuid.uuid4())
        with self.app.state.session_factory() as db:
            db.add_all([
                Tenant(id=self.t1, name="Commercial Matrix Tenant", policy_version="v1"),
                User(id=self.u1, email="buyer@brenna.local", password_hash=hash_password("BuyPass!1")),
            ])
            db.flush()
            db.add(Membership(tenant_id=self.t1, user_id=self.u1, role="owner"))
            db.commit()
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "buyer@brenna.local", "password": "BuyPass!1", "tenant_id": self.t1
        })
        self._seq = 0

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self.tmp.cleanup()

    def _set_sub(self, product: str, status_val: str) -> None:
        self._seq += 1
        payload = json.dumps({
            "id": f"evt_g5_{self._seq}",
            "type": "customer.subscription.updated",
            "created": int(time.time()) + self._seq,
            "data": {
                "tenant_id": self.t1,
                "product": product,
                "provider_subscription_id": f"sub_{product}",
                "provider_status": status_val,
            },
        }).encode("utf-8")
        sig = sign_test_webhook(payload, self.settings.stripe_webhook_secret, int(time.time()))
        r = self.client.post("/api/v1/platform/billing/webhooks/stripe", content=payload, headers={"Stripe-Signature": sig})
        self.assertEqual(r.status_code, 200)

    def test_all_eight_combinations_and_cancellations(self) -> None:
        routes = {
            "market": "/api/v1/market/summary",
            "treasury": "/api/v1/treasury/summary",
            "business_os": "/api/v1/business-os/summary",
        }
        for combo in itertools.product([False, True], repeat=3):
            flags = dict(zip(["market", "treasury", "business_os"], combo))
            for prod, active in flags.items():
                self._set_sub(prod, "active" if active else "canceled")
            for prod, active in flags.items():
                res = self.client.get(routes[prod])
                self.assertEqual(res.status_code, 200 if active else 403)

    def test_cross_product_grant_and_revocation(self) -> None:
        self._set_sub("business_os", "active")
        self._set_sub("treasury", "active")
        self._set_sub("market", "canceled")

        # Create grant business_os -> treasury
        g = self.client.post("/api/v1/platform/grants", json={
            "source_record_id": "INV-001",
            "source_version": "v1",
            "permitted_fields": ["amount_due_usd"],
            "purpose": "Treasury obligation reconciliation",
            "source_product": "business_os",
            "target_product": "treasury",
        })
        self.assertEqual(g.status_code, 200)
        gid = g.json()["id"]

        # Read succeeds while active
        ok = self.client.get(f"/api/v1/platform/grants/{gid}/read")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["permitted_fields"], ["amount_due_usd"])

        # Revoke -> 403 on subsequent read
        rev = self.client.post(f"/api/v1/platform/grants/{gid}/revoke")
        self.assertEqual(rev.status_code, 200)
        denied = self.client.get(f"/api/v1/platform/grants/{gid}/read")
        self.assertEqual(denied.status_code, 403)
