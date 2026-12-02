"""Multi-tenant integration & numerical tests for the mounted /research33 expansion and DSR gate."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.platform.config import Settings
from backend.app.platform.models import Membership, SubscriptionRecord, Tenant, User
from backend.app.platform.security import create_session, hash_password
from quant.engine.multiple_testing import deflated_sharpe_ratio


class TestResearch33Integration(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        db_path = Path(self._tmp.name) / "r33_int.db"
        self.cfg = Settings(app_env="local", database_url=f"sqlite:///{db_path}")
        self.app = create_app(self.cfg)
        self.client = TestClient(self.app)

        boot = self.client.post("/api/v1/platform/demo/bootstrap")
        self.assertEqual(boot.status_code, 200)
        self.owner_a_headers = {"Authorization": f"Bearer {boot.json()['token']}"}
        self.tenant_a_id = boot.json()["tenant_id"]
        self.client.cookies.clear()

        # Create a second independent organization (Tenant B) + a non-owner analyst/viewer in Tenant A
        db = self.app.state.session_factory()
        try:
            tenant_b = Tenant(name="Second Research Org", policy_version="v1")
            user_b = User(email="bob@tenantb.local", password_hash=hash_password("TenantBPass!123"))
            analyst_a = User(email="analyst@tenanta.local", password_hash=hash_password("AnalystPass!123"))
            viewer_a = User(email="viewer@tenanta.local", password_hash=hash_password("ViewerPass!123"))
            db.add_all([tenant_b, user_b, analyst_a, viewer_a])
            db.flush()
            db.add_all(
                [
                    Membership(tenant_id=tenant_b.id, user_id=user_b.id, role="owner"),
                    Membership(tenant_id=self.tenant_a_id, user_id=analyst_a.id, role="member"),
                    Membership(tenant_id=self.tenant_a_id, user_id=viewer_a.id, role="viewer"),
                    SubscriptionRecord(
                        tenant_id=tenant_b.id,
                        product="market",
                        provider_subscription_id="sub_b_market",
                        provider_status="active",
                    ),
                ]
            )
            db.flush()
            tok_b, _ = create_session(db, self.cfg, user_b, tenant_b.id, mfa_verified=True)
            tok_analyst, _ = create_session(db, self.cfg, analyst_a, self.tenant_a_id, mfa_verified=True)
            tok_viewer, _ = create_session(db, self.cfg, viewer_a, self.tenant_a_id, mfa_verified=True)
            db.commit()
            self.owner_b_headers = {"Authorization": f"Bearer {tok_b}"}
            self.analyst_a_headers = {"Authorization": f"Bearer {tok_analyst}"}
            self.viewer_a_headers = {"Authorization": f"Bearer {tok_viewer}"}
        finally:
            db.close()

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self._tmp.cleanup()

    def test_auth_entitlement_two_tenant_isolation_and_role_mapping(self) -> None:
        # Unauthenticated rejected
        unauth = self.client.get("/research33/api/v2/research33/features")
        self.assertEqual(unauth.status_code, 401)

        # All 33 ideas mapped for authenticated Tenant A
        feats = self.client.get("/research33/api/v2/research33/features", headers=self.owner_a_headers)
        self.assertEqual(feats.status_code, 200)
        self.assertEqual({r["id"] for r in feats.json()}, set(range(1, 34)))

        # Create contemporaneous source in Tenant A
        now_obs = (datetime.now(UTC) - timedelta(minutes=2)).isoformat()
        src = self.client.post(
            "/research33/api/v2/research33/resources",
            json={
                "kind": "source",
                "payload": {
                    "observed_at": now_obs,
                    "payload": {"mid_price": "96420.50", "bid": "96418.00", "ask": "96423.00"},
                    "license_id": "LIC-TEST-01",
                    "permitted": ["display", "derived", "share", "export"],
                    "reconstructed": False,
                },
            },
            headers=self.owner_a_headers,
        )
        self.assertEqual(src.status_code, 201)
        src_id = src.json()["id"]

        # Tenant B cannot read Tenant A's source, even if spoofing X-Tenant-ID headers!
        cross = self.client.get(
            f"/research33/api/v2/research33/resources/{src_id}",
            headers={**self.owner_b_headers, "X-Tenant-ID": self.tenant_a_id},
        )
        self.assertEqual(cross.status_code, 404)

        # Ordinary member (mapped to 'analyst', never 'owner') cannot create owner-only committee
        non_owner_comm = self.client.post(
            "/research33/api/v2/research33/resources",
            json={
                "kind": "committee",
                "payload": {
                    "subject_id": src_id,
                    "members": ["u1"],
                    "deadline": (datetime.now(UTC) + timedelta(hours=2)).isoformat(),
                },
            },
            headers=self.analyst_a_headers,
        )
        self.assertEqual(non_owner_comm.status_code, 403)

        # Viewer role forbidden from executing tools
        viewer_tool = self.client.post(
            "/research33/api/v2/research33/tools/questions",
            json={"payload": {"coverage": {}, "remaining_budget": "0"}},
            headers=self.viewer_a_headers,
        )
        self.assertEqual(viewer_tool.status_code, 403)

        # Pausing Market subscription immediately blocks /research33 with 403
        self.client.post("/api/v1/platform/demo/toggle-subscription?product=market&active=false", headers=self.owner_a_headers)
        denied = self.client.get("/research33/api/v2/research33/features", headers=self.owner_a_headers)
        self.assertEqual(denied.status_code, 403)
        self.client.post("/api/v1/platform/demo/toggle-subscription?product=market&active=true", headers=self.owner_a_headers)

    def test_thesis_claims_reverse_stress_committee_blind_and_dsr(self) -> None:
        now_obs = (datetime.now(UTC) - timedelta(minutes=2)).isoformat()
        src = self.client.post(
            "/research33/api/v2/research33/resources",
            json={
                "kind": "source",
                "payload": {
                    "observed_at": now_obs,
                    "payload": {"mid_price": "96420.50", "bid": "96418.00", "ask": "96423.00"},
                    "license_id": "LIC-TEST-01",
                    "permitted": ["display", "derived", "share", "export"],
                    "reconstructed": False,
                },
            },
            headers=self.owner_a_headers,
        ).json()

        # Software numeric claim verification
        claim = self.client.post(
            "/research33/api/v2/research33/verify-claim",
            json={"operands": [[src["id"], "ask"], [src["id"], "bid"]], "operation": "difference", "expected": "5"},
            headers=self.owner_a_headers,
        )
        self.assertEqual(claim.status_code, 200)

        # Reject binary floats in tool inputs
        bad_float = self.client.post(
            "/research33/api/v2/research33/tools/score",
            json={"payload": {"forecasts": [{"case_id": "c1", "probability": 0.75, "outcome": 1}]}},
            headers=self.owner_a_headers,
        )
        self.assertEqual(bad_float.status_code, 422)

        # Thesis draft -> register -> revise -> integrity check
        th = self.client.post(
            "/research33/api/v2/research33/resources",
            json={
                "kind": "thesis",
                "payload": {
                    "title": "BTC Spot Absorption",
                    "symbol": "BTC/USD",
                    "hypothesis": "Holds >= 95000",
                    "deadline": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
                    "invalidation": "Spread > 10 bps",
                    "source_ids": [src["id"]],
                    "resolution": {"field": "mid_price", "operator": "gte", "threshold": "95000"},
                },
            },
            headers=self.owner_a_headers,
        )
        self.assertEqual(th.status_code, 201)
        th_id = th.json()["id"]
        reg = self.client.post(
            f"/research33/api/v2/research33/resources/{th_id}/actions",
            json={"action": "register", "expected_version": 1, "payload": {}},
            headers=self.owner_a_headers,
        )
        self.assertEqual(reg.status_code, 200)
        self.assertEqual(reg.json()["state"], "registered")

        rev = self.client.post(
            f"/research33/api/v2/research33/resources/{th_id}/actions",
            json={"action": "revise", "expected_version": 2, "payload": {"explanation": "Updated spread assumption"}},
            headers=self.owner_a_headers,
        )
        self.assertEqual(rev.status_code, 200)
        self.assertEqual(rev.json()["version"], 3)

        # Reverse stress & Contribution (#18)
        rs = self.client.post(
            "/research33/api/v2/research33/tools/reverse-stress",
            json={
                "payload": {
                    "notional": "10000",
                    "loss_threshold": "800",
                    "returns": ["-0.02", "-0.10"],
                    "spreads": ["5", "40"],
                    "slippages": ["5", "50"],
                }
            },
            headers=self.owner_a_headers,
        )
        self.assertEqual(rs.status_code, 200)

        contrib = self.client.post(
            "/research33/api/v2/research33/tools/contribution",
            json={
                "payload": {
                    "baseline": [{"case_id": "1", "probability": "0.55", "outcome": 1}],
                    "candidate": [{"case_id": "1", "probability": "0.80", "outcome": 1}],
                }
            },
            headers=self.owner_a_headers,
        )
        self.assertEqual(contrib.status_code, 200)

        integ = self.client.get("/research33/api/v2/research33/integrity", headers=self.owner_a_headers)
        self.assertTrue(integ.json()["tenant_chain_valid"])

        # Deflated Sharpe Ratio unit + endpoint check
        weak = deflated_sharpe_ratio(
            observed_sharpe=Decimal("0.65"),
            num_trials=100,
            sample_length=60,
            trial_sharpe_std=Decimal("0.80"),
        )
        self.assertFalse(weak["passes_robustness_gate"])

        strong = self.client.post(
            "/api/v1/market/research33/dsr-gate",
            json={"observed_sharpe": "2.40", "num_trials": 5, "sample_length": 250, "trial_sharpe_std": "0.30"},
            headers=self.owner_a_headers,
        )
        self.assertEqual(strong.status_code, 200)
        self.assertTrue(strong.json()["passes_robustness_gate"])


if __name__ == "__main__":
    unittest.main()
