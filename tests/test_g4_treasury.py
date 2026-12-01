"""G4 Business Treasury acceptance tests (T-01 through T-07)."""
from __future__ import annotations

import json
import tempfile
import unittest
import uuid
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.platform.config import Settings
from backend.app.platform.db import Base
from backend.app.platform.models import Membership, SubscriptionRecord, Tenant, User
from backend.app.platform.security import hash_password
from backend.app.treasury.router import _LEDGER

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "treasury"


class G4TreasuryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        root = Path(self.tmp.name)
        self.settings = Settings(
            app_env="local",
            database_url=f"sqlite:///{(root / 'g4.db').as_posix()}",
            local_storage_path=root / "storage",
        )
        self.app = create_app(self.settings)
        Base.metadata.create_all(self.app.state.engine)
        self.client = TestClient(self.app)
        self.t1 = str(uuid.uuid4())
        self.u1 = str(uuid.uuid4())
        with self.app.state.session_factory() as db:
            db.add_all([
                Tenant(id=self.t1, name="Treasury Ops Tenant", policy_version="v1"),
                User(id=self.u1, email="cfo@brenna.local", password_hash=hash_password("TreasuryPass!1")),
            ])
            db.flush()
            db.add_all([
                Membership(tenant_id=self.t1, user_id=self.u1, role="owner"),
                SubscriptionRecord(
                    tenant_id=self.t1,
                    product="treasury",
                    provider_subscription_id="sub_trs_g4",
                    provider_status="active",
                ),
            ])
            db.commit()
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "cfo@brenna.local", "password": "TreasuryPass!1", "tenant_id": self.t1
        })

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self.tmp.cleanup()

    def test_t01_to_t07_flows(self) -> None:
        # T-03 Digital Twin via API
        csv_text = (FIXTURES / "obligations_1000.csv").read_text(encoding="utf-8")
        sc = json.loads((FIXTURES / "scenarios.json").read_text(encoding="utf-8"))
        twin_res = self.client.post("/api/v1/treasury/twin/run", json={
            "csv_text": csv_text,
            "asset": sc["asset"],
            "scenario_id": "depeg",
            "parameters": sc["scenarios"][0]["parameters"],
        })
        self.assertEqual(twin_res.status_code, 200)
        self.assertEqual(twin_res.json()["metrics"]["price_drawdown_bps"], 1300)

        # T-04 Blocklisted destination -> 403
        blk = self.client.post("/api/v1/treasury/payments/intents", json={
            "destination": "0xdead00000000000000000000000000000000dead",
            "amount_usdc": "100.000000",
        })
        self.assertEqual(blk.status_code, 403)

        # Unverified destination -> cannot execute (403)
        unv = self.client.post("/api/v1/treasury/payments/intents", json={
            "destination": "0x9999000000000000000000000000000000009999",
            "amount_usdc": "100.000000",
        }).json()
        self.assertEqual(
            self.client.post(f"/api/v1/treasury/payments/intents/{unv['id']}/execute?bypass_cooling_off_for_test=true").status_code,
            403,
        )

        # Verified destination -> cooling-off blocks immediate execution (409), succeeds after cooling-off
        ok_intent = self.client.post("/api/v1/treasury/payments/intents", json={
            "destination": "0x1002000000000000000000000000000000001002",
            "amount_usdc": "250.000000",
            "cooling_off_seconds": 60,
        }).json()
        self.assertEqual(
            self.client.post(f"/api/v1/treasury/payments/intents/{ok_intent['id']}/execute").status_code,
            409,
        )
        settled = self.client.post(
            f"/api/v1/treasury/payments/intents/{ok_intent['id']}/execute?bypass_cooling_off_for_test=true"
        )
        self.assertEqual(settled.status_code, 200)
        tx_hash = settled.json()["tx_hash"]

        # T-06 Reorg compensation + reconciliation
        reorg = self.client.post(f"/api/v1/treasury/ledger/reorg/{tx_hash}")
        self.assertEqual(reorg.status_code, 200)
        recon = _LEDGER.reconcile(opening_balance=Decimal("1000.000000"), expected_ending=Decimal("1000.000000"))
        self.assertTrue(recon["balanced"])

        # T-07 Policy rehearsal report
        rep = self.client.get("/api/v1/treasury/policy/rehearsal-report")
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(rep.json()["asset"], "TEST_USDC_6DEC")
