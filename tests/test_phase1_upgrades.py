"""Tests for Phase 1 newly exposed OS5/OS6, Market portfolio/PIT, and Treasury pause/ledger endpoints."""
from __future__ import annotations

import unittest

from fastapi.testclient import TestClient

from backend.app.main import create_app


class Phase1UpgradeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(create_app())
        boot = self.client.post("/api/v1/platform/demo/bootstrap")
        self.assertEqual(boot.status_code, 200)
        self.headers = {"Authorization": f"Bearer {boot.json()['token']}"}

    def test_os5_views_and_os6_coop_decision(self) -> None:
        r1 = self.client.get("/api/v1/business-os/resolution/RESTORE-TEST-01/views", headers=self.headers)
        self.assertEqual(r1.status_code, 200)
        self.assertTrue(r1.json()["views"]["observer"]["allowed"])

        r2 = self.client.post(
            "/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent?active=false",
            headers=self.headers,
        )
        self.assertEqual(r2.status_code, 200)
        self.assertFalse(r2.json()["views"]["observer"]["allowed"])
        self.assertEqual(r2.json()["views"]["observer"]["status_code"], 403)

        # Restore consent
        self.client.post(
            "/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent?active=true",
            headers=self.headers,
        )

        # OS6 opt-in & reverse without leaking competitor pool counts
        c1 = self.client.post(
            "/api/v1/business-os/buying-coop/decision",
            headers=self.headers,
            json={"action": "opt_in", "offer_id": "OFFER-TIER3", "units": 10, "commitment_id": "test-coop-1"},
        )
        self.assertEqual(c1.status_code, 200)
        self.assertNotIn("active_units", c1.text)
        self.assertEqual(c1.json()["commitments"][-1]["own_unit_price_usd"], "36.00")

        c2 = self.client.post(
            "/api/v1/business-os/buying-coop/decision",
            headers=self.headers,
            json={"action": "reverse", "offer_id": "OFFER-TIER3", "units": 10, "commitment_id": "test-coop-1"},
        )
        self.assertEqual(c2.status_code, 200)
        self.assertEqual(c2.json()["commitments"][-1]["status"], "reversed")

    def test_market_portfolio_and_pit_cutoff(self) -> None:
        pit_early = self.client.get(
            "/api/v1/market/pit-events?as_of=2026-12-01T12:00:00Z",
            headers=self.headers,
        )
        self.assertEqual(pit_early.status_code, 200)
        ids_early = {e["event_id"] for e in pit_early.json()["events"]}
        self.assertIn("PIT-BTC-001", ids_early)
        self.assertNotIn("PIT-SUI-004", ids_early)

        pit_late = self.client.get(
            "/api/v1/market/pit-events?as_of=2026-12-04T00:00:00Z",
            headers=self.headers,
        )
        self.assertEqual(pit_late.status_code, 200)
        self.assertIn("PIT-SUI-004", {e["event_id"] for e in pit_late.json()["events"]})

        port = self.client.get("/api/v1/market/paper-broker/portfolio", headers=self.headers)
        self.assertEqual(port.status_code, 200)
        self.assertIn("total_equity_usd", port.json())

    def test_treasury_pause_and_ledger_entries(self) -> None:
        p1 = self.client.post("/api/v1/treasury/policy/pause?paused=true", headers=self.headers)
        self.assertEqual(p1.status_code, 200)
        self.assertTrue(p1.json()["paused"])

        blocked = self.client.post(
            "/api/v1/treasury/payments/intents",
            headers=self.headers,
            json={"destination": "0x1002000000000000000000000000000000001002", "amount_usdc": "10.000000"},
        )
        self.assertEqual(blocked.status_code, 409)

        p2 = self.client.post("/api/v1/treasury/policy/pause?paused=false", headers=self.headers)
        self.assertEqual(p2.status_code, 200)
        self.assertFalse(p2.json()["paused"])

        entries = self.client.get("/api/v1/treasury/ledger/entries", headers=self.headers)
        self.assertEqual(entries.status_code, 200)
        self.assertIn("0x1002000000000000000000000000000000001002", entries.json()["allowlisted_destinations"])
        self.assertIn("0xdead00000000000000000000000000000000dead", entries.json()["blocklisted_destinations"])


if __name__ == "__main__":
    unittest.main()
