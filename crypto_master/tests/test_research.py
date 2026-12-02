from datetime import UTC, datetime, timedelta
from decimal import Decimal as D

import pytest

from quant.engine.contracts import Candle
from quant.engine.research import gaps, inference_cost, postmortem, stablecoin_signed_units

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def candle(ts):
    return Candle(
        symbol="BTC/USD",
        ts=ts,
        available_at=ts,
        open=D(110),
        high=D(111),
        low=D(109),
        close=D(110),
        volume=D(1),
    )


def test_gap_ranges():
    assert gaps([candle(NOW), candle(NOW + timedelta(minutes=3))], timedelta(minutes=1)) == [
        (NOW + timedelta(minutes=1), NOW + timedelta(minutes=2))
    ]


def test_gap_duplicate():
    with pytest.raises(ValueError):
        gaps([candle(NOW), candle(NOW)], timedelta(minutes=1))


def test_postmortem_waits():
    assert postmortem(NOW, D(100), [])["status"] == "awaiting_horizon_data"


def test_postmortem_coverage_failure():
    assert (
        postmortem(NOW, D(100), [candle(NOW + timedelta(hours=25))])["status"]
        == "missing_horizon_coverage"
    )


def test_postmortem_measurement():
    assert postmortem(NOW, D(100), [candle(NOW + timedelta(hours=24))])["spot_change"] == "0.1"


def test_exact_token_cost():
    assert inference_cost(1000, 200, D(1), D(5)) == D("0.002")


def test_stablecoin_units():
    assert stablecoin_signed_units([("mint", D(100)), ("burn", D(40))]) == D(60)


def test_invalid_flow():
    with pytest.raises(ValueError):
        stablecoin_signed_units([("transfer", D(5))])
