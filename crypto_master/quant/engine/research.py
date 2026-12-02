"""Pure research utilities for backfill QA, post-mortems and cost accounting."""

from datetime import datetime, timedelta
from decimal import Decimal

from .contracts import Candle, D


def gaps(candles: list[Candle], interval: timedelta) -> list[tuple[datetime, datetime]]:
    if interval <= timedelta(0):
        raise ValueError("Positive interval required")
    ordered = sorted(candles, key=lambda c: c.ts)
    if len({c.ts for c in ordered}) != len(ordered):
        raise ValueError("Duplicate observation times")
    return [
        (a.ts + interval, b.ts - interval)
        for a, b in zip(ordered, ordered[1:], strict=False)
        if b.ts - a.ts > interval
    ]


def postmortem(
    sealed_at: datetime,
    reference_price: Decimal,
    observations: list[Candle],
    horizon: timedelta = timedelta(hours=24),
) -> dict[str, str]:
    if reference_price <= 0 or horizon <= timedelta(0):
        raise ValueError("Invalid postmortem reference")
    target = sealed_at + horizon
    eligible = [c for c in observations if c.ts >= target and c.available_at >= c.ts]
    if not eligible:
        return {"status": "awaiting_horizon_data", "target": target.isoformat()}
    selected = min(eligible, key=lambda c: c.ts)
    if selected.ts - target > timedelta(minutes=5):
        return {"status": "missing_horizon_coverage", "target": target.isoformat()}
    return {
        "status": "measured",
        "reference_price": str(reference_price),
        "target": target.isoformat(),
        "observed_at": selected.ts.isoformat(),
        "observed_open": str(selected.open),
        "spot_change": str(selected.open / reference_price - D(1)),
        "notice": "Realized price change; no strategy PnL or predictive-causation claim.",
    }


def inference_cost(
    input_tokens: int,
    output_tokens: int,
    input_usd_per_million: Decimal,
    output_usd_per_million: Decimal,
) -> Decimal:
    if (
        min(input_tokens, output_tokens) < 0
        or min(input_usd_per_million, output_usd_per_million) < 0
    ):
        raise ValueError("Negative usage or rate")
    return (
        D(input_tokens) * input_usd_per_million + D(output_tokens) * output_usd_per_million
    ) / D(1000000)


def stablecoin_signed_units(logs: list[tuple[str, Decimal]]) -> Decimal:
    total = D(0)
    for direction, amount in logs:
        if amount < 0 or direction not in ("mint", "burn"):
            raise ValueError("Invalid token flow")
        total += amount if direction == "mint" else -amount
    return total
