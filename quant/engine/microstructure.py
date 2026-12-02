from collections import deque
from datetime import datetime, timedelta
from decimal import Decimal

from .contracts import Book, D, Trade


def ofi(previous: Book, current: Book) -> Decimal:
    """Best-level Cont-style order-flow imbalance, measured in base units."""
    if previous.symbol != current.symbol or current.ts <= previous.ts:
        raise ValueError("Require same symbol and increasing snapshots")
    bid = current.bid_size if current.bid >= previous.bid else D(0)
    bid -= previous.bid_size if current.bid <= previous.bid else D(0)
    ask = current.ask_size if current.ask <= previous.ask else D(0)
    ask -= previous.ask_size if current.ask >= previous.ask else D(0)
    return bid - ask


def tbsr(trades: list[Trade]) -> Decimal | None:
    buy = sum((t.qty for t in trades if t.side == "BUY"), D(0))
    sell = sum((t.qty for t in trades if t.side == "SELL"), D(0))
    return buy / sell if sell else None


def vpin(trades: list[Trade], bucket_volume: Decimal, window: int = 50) -> Decimal | None:
    """Equal-volume signed-trade toxicity proxy, excluding incomplete buckets.

    Explicit aggressor labels required; not the original bulk-classified VPIN estimator.
    """
    if bucket_volume <= 0 or window < 1:
        raise ValueError("Positive bucket volume and window required")
    if any(a.ts > b.ts for a, b in zip(trades, trades[1:], strict=False)):
        raise ValueError("Trades must be chronological")
    completed: deque[Decimal] = deque(maxlen=window)
    used, signed = D(0), D(0)
    for trade in trades:
        remaining = trade.qty
        while remaining:
            chunk = min(remaining, bucket_volume - used)
            signed += chunk if trade.side == "BUY" else -chunk
            remaining -= chunk
            used += chunk
            if used == bucket_volume:
                completed.append(abs(signed) / bucket_volume)
                used, signed = D(0), D(0)
    return sum(completed, D(0)) / D(len(completed)) if len(completed) == window else None


def event_shock(
    before: Decimal, after: Decimal, elapsed: timedelta, volume: Decimal, baseline_volume: Decimal
) -> bool:
    if not (0 <= before <= 1 and 0 <= after <= 1):
        raise ValueError("Probabilities outside [0,1]")
    return (
        timedelta(0) < elapsed <= timedelta(minutes=15)
        and abs(after - before) > D("0.08")
        and baseline_volume > 0
        and volume >= baseline_volume * D(2)
    )


def available_records(records: list[dict[str, object]], as_of: datetime) -> list[dict[str, object]]:
    result: list[dict[str, object]] = []
    for record in records:
        stamp = record.get("available_at")
        if isinstance(stamp, datetime) and stamp <= as_of:
            result.append(record)
    return result


def skew_25d(options: list[tuple[Decimal, Decimal, str]]) -> Decimal | None:
    """Interpolate IV at signed 25 delta. Caller groups by identical asset and expiry."""

    def interpolate(target: Decimal, kind: str) -> Decimal | None:
        rows = sorted((delta, iv) for delta, iv, side in options if side == kind)
        for delta, iv in rows:
            if delta == target:
                return iv
        for (x0, y0), (x1, y1) in zip(rows, rows[1:], strict=False):
            if x0 < target < x1:
                return y0 + (y1 - y0) * (target - x0) / (x1 - x0)
        return None

    call, put = interpolate(D("0.25"), "C"), interpolate(D("-0.25"), "P")
    return call - put if call is not None and put is not None else None
