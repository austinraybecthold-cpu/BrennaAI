from datetime import UTC, datetime, timedelta

import pytest
from pydantic import ValidationError

from quant.engine.backtest import model_gate, run, walk_forward
from quant.engine.contracts import Book, Candle, D, PaperOrder, Portfolio, RiskPolicy, Trade
from quant.engine.microstructure import event_shock, ofi, skew_25d, tbsr, vpin
from quant.engine.receipts import GENESIS, canonical, seal, verify_chain
from quant.engine.risk import REQUIRED_FEEDS, evaluate, slices

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def book(**kw):
    return Book.model_validate(
        dict(symbol="BTC/USD", ts=NOW, bid="99.9", ask="100.1", bid_size="10", ask_size="10") | kw
    )


def order(**kw):
    return PaperOrder.model_validate(
        dict(
            symbol="BTC/USD", side="BUY", qty="1", limit_price="100.1", idempotency_key="order-0001"
        )
        | kw
    )


def portfolio(**kw):
    return Portfolio.model_validate(
        dict(cash="10000", equity="10000", start_of_day_equity="10000", positions={}, marks={}) | kw
    )


def test_decimal_contract_serialization():
    assert order().model_dump(mode="json")["qty"] == "1"


@pytest.mark.parametrize("qty", ["0", "-1", "NaN", "Infinity", 1.1])
def test_bad_quantity(qty):
    with pytest.raises(ValidationError):
        order(qty=qty)


@pytest.mark.parametrize("symbol", ["SOL/USD", "BTC/USDT", "COIN", "BTC-PERP"])
def test_asset_scope(symbol):
    with pytest.raises(ValidationError):
        order(symbol=symbol)


def test_naive_timestamp_rejected():
    with pytest.raises(ValidationError):
        book(ts=NOW.replace(tzinfo=None))


def test_crossed_book_rejected():
    with pytest.raises(ValidationError):
        book(bid="101")


def test_ofi_price_change():
    assert ofi(
        book(), book(ts=NOW + timedelta(seconds=1), bid="100", bid_size="4", ask_size="6")
    ) == D(8)


def test_ofi_same_price():
    assert ofi(book(), book(ts=NOW + timedelta(seconds=1), bid_size="12", ask_size="7")) == D(5)


def test_ofi_reversed():
    with pytest.raises(ValueError):
        ofi(book(), book())


def trade(side, qty):
    return Trade(ts=NOW, price=D(100), qty=D(qty), side=side)


def test_tbsr_unknown_without_sellers():
    assert tbsr([trade("BUY", 1)]) is None


def test_tbsr_balanced():
    assert tbsr([trade("BUY", 2), trade("SELL", 1)]) == D(2)


def test_vpin_splits_large_trade():
    assert vpin([trade("BUY", 30)], D(10), 3) == D(1)


def test_vpin_balanced_bucket():
    assert vpin([trade("BUY", 5), trade("SELL", 5)], D(10), 1) == 0


def test_vpin_excludes_partial():
    assert vpin([trade("BUY", 19)], D(10), 2) is None


@pytest.mark.parametrize("bucket,window", [(D(0), 1), (D(10), 0)])
def test_vpin_invalid(bucket, window):
    with pytest.raises(ValueError):
        vpin([], bucket, window)


@pytest.mark.parametrize(
    "after,minutes,vol,expected",
    [
        ("0.59", 15, "200", True),
        ("0.58", 15, "200", False),
        ("0.59", 16, "200", False),
        ("0.59", 15, "199", False),
        ("0.41", 15, "200", True),
    ],
)
def test_shock_boundaries(after, minutes, vol, expected):
    assert event_shock(D("0.5"), D(after), timedelta(minutes=minutes), D(vol), D(100)) is expected


def test_skew_interpolation():
    points = [
        (D("0.2"), D(60), "C"),
        (D("0.3"), D(70), "C"),
        (D("-0.2"), D(80), "P"),
        (D("-0.3"), D(90), "P"),
    ]
    assert skew_25d(points) == D(-20)


def test_skew_missing_bracket():
    assert skew_25d([(D("0.2"), D(60), "C")]) is None


def risk(**kw):
    args = dict(
        order=order(),
        portfolio=portfolio(),
        book=book(),
        policy=RiskPolicy(),
        as_of=NOW,
        heartbeats={f: NOW for f in REQUIRED_FEEDS},
        killed=False,
    )
    return evaluate(**(args | kw))


def test_risk_clean():
    assert risk() == []


def test_kill():
    assert "kill_switch" in risk(killed=True)


@pytest.mark.parametrize("feed", sorted(REQUIRED_FEEDS))
def test_missing_feed_blocks(feed):
    hb = {f: NOW for f in REQUIRED_FEEDS if f != feed}
    assert "stale_feed:" + feed in risk(heartbeats=hb)


def test_stale_book():
    assert "stale_book" in risk(book=book(ts=NOW - timedelta(seconds=16)))


def test_future_heartbeat():
    assert "stale_feed:coinbase" in risk(
        heartbeats={f: NOW + timedelta(seconds=1) for f in REQUIRED_FEEDS}
    )


def test_position_limit():
    assert "position_cap" in risk(order=order(qty="1000"))


def test_no_shorting():
    assert "short_sale" in risk(order=order(side="SELL"))


def test_daily_loss():
    assert "daily_loss" in risk(portfolio=portfolio(equity="9400"))


def test_gross_limit():
    assert "gross_cap" in risk(
        portfolio=portfolio(positions={"ETH/USD": D(59)}, marks={"ETH/USD": D(100)}),
        order=order(qty="10"),
    )


def test_sell_reduces_risk():
    assert (
        risk(
            order=order(side="SELL"),
            portfolio=portfolio(positions={"BTC/USD": D(2)}, marks={"BTC/USD": D(100)}),
        )
        == []
    )


def test_cash_check():
    assert "insufficient_cash" in risk(portfolio=portfolio(cash="1"))


def test_missing_marks():
    assert "missing_marks" in risk(portfolio=portfolio(positions={"ETH/USD": D(1)}))


def test_wide_spread():
    assert "wide_spread" in risk(book=book(bid="90"))


def test_slices_conserve_and_repeat():
    result = slices(D("1"), 7, 123)
    assert sum((q for q, _ in result), D(0)) == D(1)
    assert all(3000 <= j <= 15000 for _, j in result)
    assert result == slices(D(1), 7, 123)


def test_receipt_canonical_order():
    assert seal({"b": 2, "a": 1}) == seal({"a": 1, "b": 2})


def test_receipt_chain_tamper():
    a = {"envelope": {"v": "1"}, "prev_hash": GENESIS}
    a["sha256_hash"] = seal(a["envelope"])
    b = {"envelope": {"v": "2"}, "prev_hash": a["sha256_hash"]}
    b["sha256_hash"] = seal(b["envelope"], b["prev_hash"])
    assert verify_chain([a, b])
    b["envelope"]["v"] = "3"
    assert not verify_chain([a, b])


def test_receipt_metadata_bound():
    assert seal({"price": "1", "model_version": "v1"}) != seal(
        {"price": "1", "model_version": "v2"}
    )


def test_canonical_decimal():
    assert canonical({"x": D("0.1")}) == b'{"x":"0.1"}'


def test_receipt_nonfinite():
    with pytest.raises(ValueError):
        canonical({"x": D("NaN")})


def candles():
    return [
        Candle(
            symbol="BTC/USD",
            ts=NOW + timedelta(days=i),
            available_at=NOW + timedelta(days=i, hours=1),
            open=D(100 + i),
            high=D(102 + i),
            low=D(99 + i),
            close=D(101 + i),
            volume=D(1000),
        )
        for i in range(50)
    ]


def test_backtest_determinism():
    assert run(candles()) == run(candles())


def test_costs_reduce_net():
    net = run(candles(), fee_bps=D(50))
    free = run(candles(), fee_bps=D(0), spread_bps=D(0), slippage_bps=D(0))
    assert D(net["final_equity"]) < D(free["final_equity"])


def test_future_bar_does_not_change_prior_trade():
    original = candles()
    changed = original[:-1] + [
        original[-1].model_copy(update={"open": D(900), "high": D(1000), "close": D(950)})
    ]
    assert run(original)["trades"] == run(changed)["trades"]


def test_future_availability_rejected():
    data = [c.model_copy(update={"available_at": NOW + timedelta(days=500)}) for c in candles()]
    with pytest.raises(ValueError):
        run(data)


def test_unsorted_bars():
    with pytest.raises(ValueError):
        run(list(reversed(candles())))


@pytest.mark.parametrize("strategy", ["trend", "breakout", "mean_reversion", "buy_hold"])
def test_strategies(strategy):
    report = run(candles(), strategy)
    assert D(report["final_equity"]) > 0
    assert D(report["costs"]) >= 0


def test_walk_forward_embargo():
    for train, test in walk_forward(100, 40, 10, 2):
        assert max(train) + 2 < min(test)
        assert set(train).isdisjoint(test)


def test_model_underperformance_rejected():
    assert not model_gate(D(1), D("0.9"), 500)
    assert not model_gate(D(1), D(2), 99)
    assert model_gate(D(1), D(2), 100)
