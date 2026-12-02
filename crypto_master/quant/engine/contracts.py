from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

D = Decimal
Positive = Annotated[Decimal, Field(gt=0, allow_inf_nan=False)]
Nonnegative = Annotated[Decimal, Field(ge=0, allow_inf_nan=False)]
Symbol = Literal["BTC/USD", "ETH/USD"]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    @field_validator("*", mode="before")
    @classmethod
    def reject_float(cls, value: object) -> object:
        if isinstance(value, float):
            raise ValueError("Use decimal strings, never binary floats")
        if isinstance(value, datetime):
            if value.tzinfo is None or value.utcoffset() is None:
                raise ValueError("Timezone-aware timestamp required")
            return value.astimezone(UTC)
        return value


class Candle(Contract):
    symbol: Symbol
    ts: datetime
    available_at: datetime
    open: Positive
    high: Positive
    low: Positive
    close: Positive
    volume: Nonnegative

    @model_validator(mode="after")
    def consistency(self) -> "Candle":
        if self.high < max(self.open, self.close) or self.low > min(self.open, self.close):
            raise ValueError("Invalid OHLC envelope")
        if self.available_at < self.ts:
            raise ValueError("Availability precedes observation")
        return self


class Book(Contract):
    symbol: Symbol
    ts: datetime
    bid: Positive
    ask: Positive
    bid_size: Nonnegative
    ask_size: Nonnegative

    @model_validator(mode="after")
    def spread(self) -> "Book":
        if self.bid >= self.ask:
            raise ValueError("Locked or crossed book")
        return self


class Trade(Contract):
    ts: datetime
    price: Positive
    qty: Positive
    side: Literal["BUY", "SELL"]


class PaperOrder(Contract):
    symbol: Symbol
    side: Literal["BUY", "SELL"]
    qty: Positive
    limit_price: Positive
    idempotency_key: str = Field(min_length=8, max_length=128)


class RiskPolicy(Contract):
    max_position_fraction: Positive = D("0.20")
    max_gross_fraction: Positive = D("0.60")
    max_daily_loss_fraction: Positive = D("0.05")
    max_spread_bps: Positive = D("50")
    spot_max_age_seconds: int = Field(default=15, gt=0)
    macro_max_age_seconds: int = Field(default=300, gt=0)


class Portfolio(Contract):
    cash: Nonnegative
    equity: Positive
    start_of_day_equity: Positive
    positions: dict[str, Decimal]
    marks: dict[str, Decimal]
