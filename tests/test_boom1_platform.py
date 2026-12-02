"""Integration tests for Boom 1 solo platform capabilities (ACH/BTCPay billing, TOTP MFA, SSRF alerts, feed probe)."""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.platform.config import Settings


class TestBoom1Platform(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        db_path = Path(self._tmp.name) / "boom1.db"
        cfg = Settings(app_env="local", database_url=f"sqlite:///{db_path}")
        self.app = create_app(cfg)
        self.client = TestClient(self.app)
        boot = self.client.post("/api/v1/platform/demo/bootstrap")
        self.assertEqual(boot.status_code, 200)
        self.token = boot.json()["token"]
        self.tenant_id = boot.json()["tenant_id"]
        self.headers = {"Authorization": f"Bearer {self.token}"}

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self._tmp.cleanup()

    def test_zero_fee_ach_and_btcpay_checkout_and_settlement(self) -> None:
        for rail, expected_fee in (("ach_direct", "0.00"), ("btcpay_self_hosted", "0.00")):
            res = self.client.post(
                "/api/v1/platform/billing/checkout-intent",
                json={"products": ["market", "treasury", "business_os"], "rail": rail, "billing_cycle": "annual"},
                headers=self.headers,
            )
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["processor_fee_estimate_usd"], expected_fee)
            self.assertEqual(len(body["sha256_seal"]), 64)

            settle = self.client.post(
                f"/api/v1/platform/billing/invoices/{body['invoice_id']}/confirm-settlement",
                headers=self.headers,
            )
            self.assertEqual(settle.status_code, 200)
            self.assertEqual(settle.json()["status"], "settled_active")

        inv_list = self.client.get("/api/v1/platform/billing/invoices", headers=self.headers)
        self.assertEqual(inv_list.status_code, 200)
        self.assertEqual(len(inv_list.json()), 2)

    def test_totp_mfa_recovery_codes_password_rotate_and_session_revoke(self) -> None:
        enroll = self.client.post("/api/v1/platform/auth/mfa/enroll", headers=self.headers)
        self.assertEqual(enroll.status_code, 200)
        ebody = enroll.json()
        self.assertEqual(len(ebody["recovery_codes"]), 8)

        # Verify TOTP
        v1 = self.client.post(
            "/api/v1/platform/auth/mfa/verify",
            json={"code": ebody["current_demo_code"]},
            headers=self.headers,
        )
        self.assertEqual(v1.status_code, 200)
        self.assertEqual(v1.json()["method"], "totp")

        # Consume one recovery code (and verify single-use rejection on replay!)
        rc = ebody["recovery_codes"][0]
        v2 = self.client.post("/api/v1/platform/auth/mfa/verify", json={"code": rc}, headers=self.headers)
        self.assertEqual(v2.status_code, 200)
        self.assertEqual(v2.json()["remaining_recovery_codes"], 7)
        replay = self.client.post("/api/v1/platform/auth/mfa/verify", json={"code": rc}, headers=self.headers)
        self.assertEqual(replay.status_code, 401)

        # Open a second session and revoke others
        login2 = self.client.post(
            "/api/v1/platform/auth/login",
            json={"email": "demo@brenna.local", "password": "LocalDemo!123", "tenant_id": self.tenant_id},
        )
        self.assertEqual(login2.status_code, 200)
        s_list = self.client.get("/api/v1/platform/auth/sessions", headers=self.headers)
        self.assertGreaterEqual(s_list.json()["active_count"], 2)

        rev = self.client.post("/api/v1/platform/auth/sessions/revoke-others", headers=self.headers)
        self.assertEqual(rev.status_code, 200)
        self.assertGreaterEqual(rev.json()["revoked_count"], 1)

        rot = self.client.post(
            "/api/v1/platform/auth/password/rotate",
            json={"current_password": "LocalDemo!123", "new_password": "UpdatedStrongPass!456"},
            headers=self.headers,
        )
        self.assertEqual(rot.status_code, 200)

    def test_ssrf_webhook_guard_receipt_verifier_and_feed_probe(self) -> None:
        # Block AWS metadata & loopback SSRF
        for blocked_url in ("https://169.254.169.254/latest/meta-data", "https://localhost:8080/hook", "http://discord.com/api"):
            bad = self.client.post(
                "/api/v1/platform/alerts/test-webhook",
                json={"webhook_url": blocked_url, "dedup_key": "k1"},
                headers=self.headers,
            )
            self.assertIn(bad.status_code, (403, 422))

        ok1 = self.client.post(
            "/api/v1/platform/alerts/test-webhook",
            json={"webhook_url": "https://discord.com/api/webhooks/123", "dedup_key": "unique-boom1"},
            headers=self.headers,
        )
        self.assertEqual(ok1.status_code, 200)
        self.assertEqual(ok1.json()["status"], "staged_verified_dry_run")

        dup = self.client.post(
            "/api/v1/platform/alerts/test-webhook",
            json={"webhook_url": "https://discord.com/api/webhooks/123", "dedup_key": "unique-boom1"},
            headers=self.headers,
        )
        self.assertEqual(dup.json()["status"], "deduplicated_suppressed")

        ver = self.client.post("/api/v1/platform/receipts/verify", json={"bundle_hash": "a" * 64})
        self.assertEqual(ver.status_code, 200)
        self.assertTrue(ver.json()["verified"])

        probe = self.client.get("/api/v1/market/live-feed-probe?symbol=BTC-USD&allow_network=false", headers=self.headers)
        self.assertEqual(probe.status_code, 200)
        self.assertIn("coinbase", probe.json()["connectors"])

    def test_four_strategy_matrix_numeric_claim_binding_and_backfill_hasher(self) -> None:
        from scripts.backfill_public_market_data import build_dataset_manifest

        cmp_res = self.client.post(
            "/api/v1/market/replay/compare-strategies",
            json={"symbol": "BTC-USD", "scenario": "liquidity_cascade"},
            headers=self.headers,
        )
        self.assertEqual(cmp_res.status_code, 200)
        self.assertEqual(len(cmp_res.json()["strategies"]), 4)

        val_ok = self.client.post(
            "/api/v1/market/war-room/validate-claims",
            json={
                "symbol": "BTC-USD",
                "claims": [
                    {"field": "spot_price", "claimed_value": 96420.5, "tolerance": 1.0},
                    {"field": "vpin", "claimed_value": 0.25, "tolerance": 0.02},
                ],
            },
            headers=self.headers,
        )
        self.assertEqual(val_ok.status_code, 200)
        self.assertTrue(val_ok.json()["all_bound_verified"])

        val_bad = self.client.post(
            "/api/v1/market/war-room/validate-claims",
            json={
                "symbol": "BTC-USD",
                "claims": [{"field": "spot_price", "claimed_value": 150000.0, "tolerance": 1.0}],
            },
            headers=self.headers,
        )
        self.assertFalse(val_bad.json()["all_bound_verified"])

        manifest = build_dataset_manifest("BTC-USD")
        self.assertEqual(len(manifest["dataset_sha256"]), 64)
        self.assertEqual(manifest["missing_gap_windows"], [])


if __name__ == "__main__":
    unittest.main()
