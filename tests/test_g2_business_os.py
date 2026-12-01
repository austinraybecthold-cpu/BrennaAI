"""G2 Business OS (OS1-OS7) acceptance tests through API and domain services."""
from __future__ import annotations

import json
import tempfile
import unittest
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.business_os.buying_coop.service import BuyingCooperativeService
from backend.app.business_os.resolution.service import ResolutionCasePortal
from backend.app.main import create_app
from backend.app.platform.config import Settings
from backend.app.platform.db import Base
from backend.app.platform.models import Membership, SubscriptionRecord, Tenant, User
from backend.app.platform.security import hash_password

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "business_os"


class G2BusinessOSTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        root = Path(self.tmp.name)
        self.settings = Settings(
            app_env="local",
            database_url=f"sqlite:///{(root / 'g2.db').as_posix()}",
            local_storage_path=root / "storage",
        )
        self.app = create_app(self.settings)
        Base.metadata.create_all(self.app.state.engine)
        self.client = TestClient(self.app)
        self.t1 = str(uuid.uuid4())
        self.u1 = str(uuid.uuid4())
        with self.app.state.session_factory() as db:
            db.add_all([
                Tenant(id=self.t1, name="PrairieLink Property Services", policy_version="v1"),
                User(id=self.u1, email="ops@prairielink.local", password_hash=hash_password("OpsPass!123")),
            ])
            db.flush()
            db.add_all([
                Membership(tenant_id=self.t1, user_id=self.u1, role="owner"),
                SubscriptionRecord(
                    tenant_id=self.t1,
                    product="business_os",
                    provider_subscription_id="sub_os_g2",
                    provider_status="active",
                ),
            ])
            db.commit()
        r = self.client.post("/api/v1/platform/auth/login", json={
            "email": "ops@prairielink.local", "password": "OpsPass!123", "tenant_id": self.t1
        })
        self.assertEqual(r.status_code, 200)

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self.tmp.cleanup()

    def test_os1_os2_os3_os4_os7_api_flows(self) -> None:
        # OS1: 5 seeded, 4 alerts, 1 suppressed, 1 stale source
        csv_text = (FIXTURES / "os1_property_services.csv").read_text(encoding="utf-8")
        r1 = self.client.post("/api/v1/business-os/immune/ingest", json={
            "csv_text": csv_text, "as_of": "2026-12-01T12:00:00Z"
        })
        self.assertEqual(r1.status_code, 200)
        d1 = r1.json()
        self.assertEqual(sum(1 for x in d1["issues"] if x["outcome"] == "alert"), 4)
        self.assertEqual(sum(1 for x in d1["issues"] if x["outcome"] == "suppressed"), 1)
        self.assertEqual(len(d1["source_health"]), 1)

        # OS2: deterministic calculator
        r2 = self.client.post("/api/v1/business-os/decision-lab/hire-vs-automate", json={
            "horizon_months": 12,
            "hire_setup_cost": "1000.00",
            "hire_monthly_cost": "3000.00",
            "automation_setup_cost": "5000.00",
            "automation_monthly_cost": "500.00",
        })
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["lower_cost_option"], "automate")

        # OS3: publish v1, publish v2, rollback, and reject malicious appspec
        valid_spec = {
            "app_id": "estimate_tracker",
            "pages": [{"id": "estimates", "components": [{"type": "Table"}]}],
            "actions": [{"id": "publish", "type": "publish_estimate", "approval_required": True}],
        }
        p1 = self.client.post("/api/v1/business-os/app-builder/publish", json={"appspec": valid_spec})
        self.assertEqual(p1.status_code, 200)
        p2 = self.client.post("/api/v1/business-os/app-builder/publish", json={"appspec": valid_spec})
        self.assertEqual(p2.json()["version"], 2)
        rb = self.client.post("/api/v1/business-os/app-builder/estimate_tracker/rollback")
        self.assertEqual(rb.status_code, 200)
        self.assertEqual(rb.json()["version"], 3)

        malicious = json.loads((FIXTURES / "os3_malicious_appspecs.json").read_text(encoding="utf-8"))
        for case in malicious:
            bad = self.client.post("/api/v1/business-os/app-builder/publish", json={
                "appspec": case["appspec"], "trusted_policy": case.get("policy_fixture")
            })
            self.assertEqual(bad.status_code, 422)

        # OS4: Continuity Twin SPOF
        sc = json.loads((FIXTURES / "os4_os5_os6_scenarios.json").read_text(encoding="utf-8"))
        raw_g = sc["os4_continuity_twin"]
        r4 = self.client.post("/api/v1/business-os/continuity/analyze", json={
            "graph": {
                "process_id": raw_g["process_id"],
                "nodes": raw_g["nodes"],
                "edges": [{"from_node": e["from"], "to_node": e["to"]} for e in raw_g["edges"]],
            },
            "allowed_roles": ["intake_coordinator", "intake_backup", "operations_approver", "dispatcher", "dispatch_backup", "quality_reviewer", "quality_backup"],
            "allowed_runbooks": ["RB-TEST-01", "RB-TEST-02", "RB-TEST-03", "RB-TEST-04"],
            "allowed_node_ids": ["intake", "authorize", "dispatch", "verify"],
            "allowed_process_ids": ["RESTORATION_DISPATCH"],
        })
        self.assertEqual(r4.status_code, 200)
        self.assertEqual(r4.json()["single_points_of_failure"][0]["node_id"], "authorize")

        # OS7: Proof-of-Results endpoint
        r7 = self.client.get("/api/v1/business-os/proof/receipts")
        self.assertEqual(r7.status_code, 200)
        self.assertIn("recovery_queue", r7.json())

    def test_os5_resolution_and_os6_buying_coop(self) -> None:
        sc = json.loads((FIXTURES / "os4_os5_os6_scenarios.json").read_text(encoding="utf-8"))
        # OS5
        os5 = sc["os5_resolution_network"]
        portal = ResolutionCasePortal()
        portal.open_case(os5["case_id"], os5["case_fields"], os5["field_projections"])
        tok_c = portal.create_invite(os5["case_id"], "ORG-TEST-02", "contractor")
        tok_o = portal.create_invite(os5["case_id"], "ORG-TEST-03", "observer")
        self.assertEqual(portal.accept_invite(tok_c)["role"], "contractor")
        self.assertEqual(portal.accept_invite(tok_o)["role"], "observer")
        # Observer cannot see approved_budget_usd
        obs_view = portal.read_case(os5["case_id"], "observer")
        self.assertNotIn("approved_budget_usd", obs_view)
        # Revoke observer -> 403
        portal.revoke_role(os5["case_id"], "observer")
        with self.assertRaises(Exception):
            portal.read_case(os5["case_id"], "observer")
        portal.close_case(os5["case_id"])

        # OS6
        os6 = sc["os6_buying_cooperative"]
        coop = BuyingCooperativeService()
        coop.load_offers(os6["supplier_offers"])
        coop.opt_in(tenant_id="TENANT-TEST-01", commitment_id="COMMIT-01", offer_id="OFFER-01", units=6)
        coop.opt_in(tenant_id="TENANT-TEST-02", commitment_id="COMMIT-02", offer_id="OFFER-01", units=4)
        self.assertTrue(coop.offer_pool_status("OFFER-01")["threshold_met"])
        coop.decline(tenant_id="TENANT-TEST-03", offer_id="OFFER-02")
        coop.reverse(tenant_id="TENANT-TEST-02", commitment_id="COMMIT-02")
        self.assertFalse(coop.offer_pool_status("OFFER-01")["threshold_met"])
        pv1 = coop.private_view("TENANT-TEST-01")
        for forbidden in os6["forbidden_tenant_view_fields"]:
            self.assertNotIn(forbidden, pv1)
