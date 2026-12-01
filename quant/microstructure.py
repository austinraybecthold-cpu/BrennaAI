"""Quote OFI, aggressor-signed volume buckets and point-in-time visibility."""
from collections import deque
from collections.abc import Iterable, Mapping
from datetime import datetime
from decimal import Context, Decimal, ROUND_HALF_UP, localcontext
from typing import Annotated, Literal, TypeVar

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

_CONTEXT = Context(prec=60, rounding=ROUND_HALF_UP)
_ZERO = Decimal(0)
Positive = Annotated[Decimal, Field(gt=0, max_digits=24, decimal_places=12)]
Size = Annotated[Decimal, Field(ge=0, max_digits=24, decimal_places=12)]
T = TypeVar("T", bound=Mapping[str, object])


class Input(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", frozen=True, allow_inf_nan=False)
    seq: int
    symbol: str
    ts: AwareDatetime


class Quote(Input):
    bid: Positive
    bid_size_base: Size
    ask: Positive
    ask_size_base: Size

    @model_validator(mode="after")
    def check_spread(self) -> "Quote":
        if self.bid > self.ask:
            raise ValueError("Crossed quote")
        return self


class Trade(Input):
    price: Positive
    size_base: Positive
    aggressor_side: Literal["buy", "sell"]


def _check_order(previous: Input, current: Input) -> None:
    if previous.symbol != current.symbol or current.seq <= previous.seq or current.ts < previous.ts:
        raise ValueError("Expected an ordered, single-symbol stream")


def quote_ofi(quotes: Iterable[Quote]) -> tuple[Decimal, ...]:
    with localcontext(_CONTEXT):
        result: list[Decimal] = []
        previous: Quote | None = None
        for quote in quotes:
            if previous is not None:
                _check_order(previous, quote)
                result.append(
                    (quote.bid_size_base if quote.bid >= previous.bid else _ZERO)
                    - (previous.bid_size_base if quote.bid <= previous.bid else _ZERO)
                    - (quote.ask_size_base if quote.ask <= previous.ask else _ZERO)
                    + (previous.ask_size_base if quote.ask >= previous.ask else _ZERO)
                )
            previous = quote
        return tuple(result)


def volume_bucket_vpin(trades: Iterable[Trade], *, bucket_size: Decimal, window: int) -> Decimal | None:
    """Latest complete window. Split boundary trades and ignore unfinished buckets."""
    if not isinstance(bucket_size, Decimal) or not bucket_size.is_finite() or bucket_size <= 0 or window < 1:
        raise ValueError("Positive Decimal bucket size and window required")
    if bucket_size.as_tuple().exponent < -12 or bucket_size.adjusted() > 23:
        raise ValueError("Bucket size outside supported precision")
    with localcontext(_CONTEXT):
        buckets: deque[Decimal] = deque(maxlen=window)
        used = signed = _ZERO
        previous: Trade | None = None
        for trade in trades:
            if previous is not None:
                _check_order(previous, trade)
            previous = trade
            remaining = trade.size_base
            sign = 1 if trade.aggressor_side == "buy" else -1
            if used:
                consumed = min(bucket_size - used, remaining)
                used += consumed
                signed += sign * consumed
                remaining -= consumed
                if used < bucket_size:
                    continue
                buckets.append(abs(signed))
                used = signed = _ZERO
            full, remainder = divmod(remaining, bucket_size)
            buckets.extend(bucket_size for _ in range(int(min(full, window))))
            used = remainder
            signed = sign * remainder
        if len(buckets) < window:
            return None
        return sum(buckets, _ZERO) / (window * bucket_size)


def _timestamp(value: object) -> datetime:
    parsed = datetime.fromisoformat(value) if isinstance(value, str) else value
    if not isinstance(parsed, datetime) or parsed.utcoffset() is None:
        raise ValueError("Expected an aware timestamp")
    return parsed


def _visible(records: Iterable[T], field: str, as_of: datetime) -> tuple[T, ...]:
    cutoff = _timestamp(as_of)
    dated = [(_timestamp(record[field]), record) for record in records]
    return tuple(record for stamp, record in sorted(dated, key=lambda pair: pair[0]) if stamp <= cutoff)


def sec_filings_as_of(records: Iterable[T], as_of: datetime) -> tuple[T, ...]:
    return _visible(records, "filed_at", as_of)


def congressional_disclosures_as_of(records: Iterable[T], as_of: datetime) -> tuple[T, ...]:
    return _visible(records, "public_at", as_of)
