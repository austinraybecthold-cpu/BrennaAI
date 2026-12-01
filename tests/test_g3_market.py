"""G3 Market Intelligence acceptance tests (M-01 through M-08)."""
from __future__ import annotations

import json
import tempfile
import unittest
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.market.service import compute_microstructure, evaluate_ml_walk_forward
from backend.app.platform.config import Settings
from backend.app.platform.db import Base
from backend.app.platform.models import Membership, SubscriptionRecord, Tenant, User
from backend.app.platform.security import hash_password
from quant.replay_metrics import ReplayInput, ReplayPeriod

SEED = Path(__file__).resolve().parent / "fixtures" / "market" / "m01_m04_seed.json"


class G3MarketTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        root = Path(self.tmp.name)
        self.settings = Settings(
            app_env="local",
            database_url=f"sqlite:///{(root / 'g3.db').as_posix()}",
            local_storage_path=root / "storage",
        )
        self.app = create_app(self.settings)
        Base.metadata.create_all(self.app.state.engine)
        self.client = TestClient(self.app)
        self.t1 = str(uuid.uuid4())
        self.u1 = str(uuid.uuid4())
        with self.app.state.session_factory() as db:
            db.add_all([
                Tenant(id=self.t1, name="Quant Research Tenant", policy_version="v1"),
                User(id=self.u1, email="analyst@brenna.local", password_hash=hash_password("MarketPass!1")),
            ])
            db.flush()
            db.add_all([
                Membership(tenant_id=self.t1, user_id=self.u1, role="owner"),
                SubscriptionRecord(
                    tenant_id=self.t1,
                    product="market",
                    provider_subscription_id="sub_mkt_g3",
                    provider_status="active",
                ),
            ])
            db.commit()
        self.client.post("/api/v1/platform/auth/login", json={
            "email": "analyst@brenna.local", "password": "MarketPass!1", "tenant_id": self.t1
        })

    def tearDown(self) -> None:
        self.client.close()
        self.app.state.engine.dispose()
        self.tmp.cleanup()

    def test_m01_to_m08_flows(self) -> None:
        seed = json.loads(SEED.read_text(encoding="utf-8"))
        # M-01 spot ingest
        r1 = self.client.post("/api/v1/market/spot/ingest", json={
            "symbol": "BTC-USD", "ohlcv": seed["ohlcv"], "has_trades": True
        })
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["bar_count"], 2)

        # M-02 microstructure unavailable when trade-level data absent
        unavail = compute_microstructure([], [], bucket_size=Decimal("0.40"), window=2)
        self.assertFalse(unavail["available"])

        # M-05 Replay Lab
        r5 = self.client.post("/api/v1/market/replay/run", json={
            "periods": [{"gross_return": "0.02", "turnover": "1.0", "baseline_return": "0.01"}],
            "fee_bps": "5",
            "slippage_bps": "2",
            "periods_per_year": 252,
        })
        self.assertEqual(r5.status_code, 200)
        self.assertTrue(r5.json()["beats_baseline"])

        # M-06 ML walk-forward + keep baseline on underperformance
        ml_res = evaluate_ml_walk_forward(
            train_end=datetime(2026, 11, 1, tzinfo=UTC),
            test_start=datetime(2026, 11, 2, tzinfo=UTC),
            model_replay=ReplayInput(
                periods=(ReplayPeriod(gross_return=Decimal("0.001"), turnover=Decimal("1"), baseline_return=Decimal("0.01")),),
                fee_bps=Decimal("5"), slippage_bps=Decimal("2"), periods_per_year=252,
            ),
        )
        self.assertEqual(ml_res["selected_model"], "baseline_retained")

        # M-07 War Room SSE
        r7 = self.client.get("/api/v1/market/war-room/stream?topic=BTC-Spot")
        self.assertEqual(r7.status_code, 200)
        self.assertIn("synthesis_chair", r7.text)

        # M-08 Paper broker + leverage rejection + kill switch
        lev = self.client.post("/api/v1/market/paper-broker/orders", json={
            "symbol": "BTC-USD", "side": "buy", "notional_usd": "1000.00", "leverage": "2"
        })
        self.assertEqual(lev.status_code, 403)

        ok = self.client.post("/api/v1/market/paper-broker/orders", json={
            "symbol": "BTC-USD", "side": "buy", "notional_usd": "1000.00"
        })
        self.assertEqual(ok.status_code, 200)

        self.client.post("/api/v1/market/paper-broker/kill-switch?active=true")
        blocked = self.client.post("/api/v1/market/paper-broker/orders", json={
            "symbol": "BTC-USD", "side": "buy", "notional_usd": "500.00"
        })
        self.assertEqual(blocked.status_code, 409)
        self.client.post("/api/v1/market/paper-broker/kill-switch?active=false")
