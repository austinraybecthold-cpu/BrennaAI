"""G6 acceptance tests: G1-10 business memory ACLs, H-06 CASES.csv, H-07 read API latency, H-09 activation gates."""
from __future__ import annotations

import csv
import tempfile
import unittest
import uuid
from pathlib import Path
from time import perf_counter

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.platform.config import Settings
from backend.app.platform.db import Base
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.models import CapabilityActivation, Membership, SubscriptionRecord, Tenant, User
from backend.app.platform.security import AuthContext, enforce_product_access, hash_password

CASES_CSV = Path(__file__).resolve().parents[1] / "docs" / "acceptance" / "CASES.csv"


class G6AcceptanceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        root = Path(self.tmp.name)
        self.settings = Settings(
            app_env="local",
            database_url=f"sqlite:///{(root / 'g6.db').as_posix()}",
            local_storage_path=root / "storage",
        )
        self.app = create_app(self.settings)
        Base.metadata.create_all(self.app.state.engine)
        self.client = TestClient(self.app)
        self.t1 = str(uuid.uuid4())
        self.u_owner = str(uuid.uuid4())
        self.u_viewer = str(uuid.uuid4())
        with self.app.state.session_factory() as db:
            db.add_all([
                Tenant(id=self.t1, name="Acceptance Tenant", policy_version="v1"),
                User(id=self.u_owner, email="owner@g6.local", password_hash=hash_password("G6Pass!1")),
                User(id=self.u_viewer, email="viewer@g6.local", password_hash=hash_password("G6Pass!2")),
            ])
            db.flush()
            db.add_all([
                Membership(tenant_id=self.t1, user_id=self.u_owner, role="owner"),
                Membership(tenant_id=self.t1, user_id=self.u_viewer, role="viewer"),
                SubscriptionRecord(
                    tenant_id=self.t1, product="business_os", provider_subscription_id="sub_os", provider_status="active"
                ),
                SubscriptionRecord(
                    tenant_id=self.t1, product="market", provider_subscription_id="sub_mkt", provider_status="active"
                ),
                CapabilityActivation(
                    capability_id="MARKET_HOUSE_DISCLOSURES",
                    product="market",
                    activation_status="pending_review",
                    allowed_scope="synthetic_only",
                ),
            ])
            db.commit()

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self.tmp.cleanup()

    def test_g1_10_memory_versioning_and_acl(self) -> None:
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "owner@g6.local", "password": "G6Pass!1", "tenant_id": self.t1
        })
        w1 = self.client.post("/api/v1/platform/memory", json={
            "product": "business_os",
            "memory_key": "ops_sop",
            "acl_roles": ["owner"],
            "provenance": "owner_manual",
            "content": {"rule": "escalate after 24h"},
        })
        self.assertEqual(w1.status_code, 200)
        self.assertEqual(w1.json()["version"], 1)

        r_ok = self.client.get("/api/v1/platform/memory/business_os/ops_sop")
        self.assertEqual(r_ok.status_code, 200)

        # Viewer denied by memory ACL even inside same tenant & product
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "viewer@g6.local", "password": "G6Pass!2", "tenant_id": self.t1
        })
        r_denied = self.client.get("/api/v1/platform/memory/business_os/ops_sop")
        self.assertEqual(r_denied.status_code, 403)

    def test_h06_cases_inventory_and_h09_activation_gate(self) -> None:
        with CASES_CSV.open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        ids = {r["id"] for r in rows}
        self.assertTrue({"M", "T", "O", "X", "F01", "F18"}.issubset(ids))

        # H-09: Subscribed to market, but pending_review capability is denied server-side
        with self.app.state.session_factory() as db:
            auth = AuthContext(
                user_id=uuid.UUID(self.u_owner),
                tenant_id=uuid.UUID(self.t1),
                role="owner",
                policy_version="v1",
                mfa_verified=True,
            )
            with self.assertRaises(Exception):
                enforce_product_access(db, auth, ProductKey.MARKET, capability_id="MARKET_HOUSE_DISCLOSURES")

    def test_h07_read_api_p95_under_500ms(self) -> None:
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "owner@g6.local", "password": "G6Pass!1", "tenant_id": self.t1
        })
        timings_ms: list[float] = []
        for _ in range(20):
            t0 = perf_counter()
            r = self.client.get("/api/v1/platform/me")
            timings_ms.append((perf_counter() - t0) * 1000.0)
            self.assertEqual(r.status_code, 200)
        timings_ms.sort()
        p95 = timings_ms[int(len(timings_ms) * 0.95) - 1]
        self.assertLess(p95, 500.0)
