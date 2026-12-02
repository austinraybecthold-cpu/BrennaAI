"""Unit tests for the integrated Crypto Master pure quant.engine modules."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
import unittest

from pydantic import ValidationError

from quant.engine.backtest import model_gate, run as run_backtest, walk_forward
from quant.engine.contracts import Book, Candle, D, PaperOrder, Portfolio, RiskPolicy, Trade
from quant.engine.microstructure import available_records, event_shock, ofi, skew_25d, tbsr, vpin
from quant.engine.receipts import GENESIS, seal, verify_chain
from quant.engine.research import gaps, inference_cost, postmortem, stablecoin_signed_units
from quant.engine.risk import REQUIRED_FEEDS, evaluate, slices

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)


class TestCryptoMasterEngine(unittest.TestCase):
    def _book(self, **kw) -> Book:
        return Book.model_validate(
            dict(symbol="BTC/USD", ts=NOW, bid="96410.0", ask="96420.0", bid_size="8.5", ask_size="6.0") | kw
        )

    def _order(self, **kw) -> PaperOrder:
        return PaperOrder.model_validate(
            dict(symbol="BTC/USD", side="BUY", qty="0.1", limit_price="96425.0", idempotency_key="ord-0001") | kw
        )

    def test_contracts_reject_float_and_derivatives(self) -> None:
        with self.assertRaises(ValidationError):
            self._order(qty=0.1)
        with self.assertRaises(ValidationError):
            self._order(symbol="BTC-PERP")
        with self.assertRaises(ValidationError):
            self._book(bid="97000.0")

    def test_ofi_tbsr_vpin_shock_and_skew(self) -> None:
        b0 = self._book()
        b1 = self._book(ts=NOW + timedelta(seconds=1), bid="96415.0", bid_size="10.0", ask_size="4.0")
        self.assertEqual(ofi(b0, b1), D("12.0"))

        trades = [
            Trade(ts=NOW, price=D("96420"), qty=D("6"), side="BUY"),
            Trade(ts=NOW + timedelta(seconds=1), price=D("96419"), qty=D("3"), side="SELL"),
        ]
        self.assertEqual(tbsr(trades), D("2"))
        self.assertEqual(vpin([Trade(ts=NOW, price=D("96420"), qty=D("20"), side="BUY")], D("10"), 2), D("1"))
        self.assertIsNone(vpin([Trade(ts=NOW, price=D("96420"), qty=D("15"), side="BUY")], D("10"), 2))

        self.assertTrue(event_shock(D("0.50"), D("0.59"), timedelta(minutes=12), D("240"), D("100")))
        self.assertFalse(event_shock(D("0.50"), D("0.57"), timedelta(minutes=12), D("240"), D("100")))

        skew = skew_25d(
            [
                (D("0.20"), D("52"), "C"),
                (D("0.30"), D("56"), "C"),
                (D("-0.20"), D("58"), "P"),
                (D("-0.30"), D("62"), "P"),
            ]
        )
        self.assertEqual(skew, D("-6"))

        recs = [
            {"id": "past", "available_at": NOW - timedelta(minutes=5)},
            {"id": "future", "available_at": NOW + timedelta(minutes=5)},
        ]
        self.assertEqual([r["id"] for r in available_records(recs, NOW)], ["past"])

    def test_cost_aware_backtest_and_walk_forward_embargo(self) -> None:
        candles = [
            Candle(
                symbol="BTC/USD",
                ts=NOW + timedelta(hours=i),
                available_at=NOW + timedelta(hours=i),
                open=D(90000 + i * 120),
                high=D(90150 + i * 120),
                low=D(89900 + i * 120),
                close=D(90080 + i * 120),
                volume=D("25"),
            )
            for i in range(30)
        ]
        for strat in ("trend", "mean_reversion", "breakout", "buy_hold"):
            out = run_backtest(candles, strategy=strat, lookback=10)
            self.assertEqual(out["strategy"], strat)
            self.assertIn("sharpe", out)

        folds = walk_forward(120, train=60, test=20, embargo=2)
        for tr, te in folds:
            self.assertGreaterEqual(te.start - tr.stop, 2)
        self.assertTrue(model_gate(D("0.02"), D("0.035"), holdout_rows=120))

    def test_receipt_chain_postmortem_stablecoin_and_risk_gate(self) -> None:
        env1 = {"symbol": "BTC/USD", "ts": NOW, "ref_price": D("94200")}
        h1 = seal(env1, GENESIS)
        env2 = {"symbol": "ETH/USD", "ts": NOW + timedelta(minutes=5), "ref_price": D("3410")}
        h2 = seal(env2, h1)
        chain = [
            {"prev_hash": GENESIS, "envelope": env1, "sha256_hash": h1},
            {"prev_hash": h1, "envelope": env2, "sha256_hash": h2},
        ]
        self.assertTrue(verify_chain(chain))

        obs = [
            Candle(
                symbol="BTC/USD",
                ts=NOW + timedelta(hours=24),
                available_at=NOW + timedelta(hours=24),
                open=D("96420"),
                high=D("96500"),
                low=D("96300"),
                close=D("96450"),
                volume=D("12"),
            )
        ]
        pm = postmortem(NOW, D("94200"), obs)
        self.assertEqual(pm["status"], "measured")
        self.assertEqual(stablecoin_signed_units([("mint", D("250000000")), ("burn", D("75000000"))]), D("175000000"))
        self.assertEqual(inference_cost(2000, 500, D("2.5"), D("10")), D("0.01"))
        self.assertEqual(len(gaps(obs + [obs[0].model_copy(update={"ts": NOW + timedelta(hours=26)})], timedelta(hours=1))), 1)

        port = Portfolio.model_validate(
            dict(cash="100000", equity="100000", start_of_day_equity="100000", positions={}, marks={})
        )
        hb = {f: NOW for f in REQUIRED_FEEDS}
        self.assertEqual(evaluate(self._order(), port, self._book(), RiskPolicy(), NOW, hb, killed=False), [])
        self.assertIn("kill_switch", evaluate(self._order(), port, self._book(), RiskPolicy(), NOW, hb, killed=True))
        plan = slices(D("1.0"), 4, seed=42)
        self.assertEqual(sum((q for q, _ in plan), D(0)), D("1.0"))


if __name__ == "__main__":
    unittest.main()
