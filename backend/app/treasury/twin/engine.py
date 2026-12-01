"""Deterministic local test-asset simulation. Callers supply already-read records."""
from collections import Counter
from collections.abc import Iterable, Mapping
from datetime import date
from decimal import Context, Decimal, ROUND_HALF_UP, localcontext
from typing import Annotated, Literal, TypeAlias

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator, model_validator

_CONTEXT = Context(prec=60, rounding=ROUND_HALF_UP)
_SCALE = Decimal("0.000001")
Nat = Annotated[int, Field(ge=0)]
Positive = Annotated[int, Field(gt=0)]
Bps = Annotated[int, Field(ge=0, le=10000)]
Metric: TypeAlias = Decimal | int | str


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


class Obligation(Model):
    obligation_id: Annotated[str, Field(min_length=1)]
    vendor: str
    due_date: date
    amount_usdc: Annotated[Decimal, Field(gt=0, max_digits=24, decimal_places=6)]
    priority: str
    category: str

    @field_validator("due_date", "amount_usdc", mode="before")
    @classmethod
    def parse_csv(cls, value: object, info: ValidationInfo) -> object:
        if not isinstance(value, str):
            return value
        if info.field_name == "due_date":
            return date.fromisoformat(value)
        try:
            parsed = Decimal(value)
        except ArithmeticError as exc:
            raise ValueError("Invalid amount") from exc
        if not parsed.is_finite() or parsed.as_tuple().exponent != -6:
            raise ValueError("CSV amounts require six fractional places")
        return parsed


class Asset(Model):
    id: Literal["TEST_USDC_6DEC"]
    network: Literal["local_simulation"]
    decimals: Literal[6]
    reference_price_usd_micros: Positive


class Depeg(Model):
    start_offset_seconds: Nat
    duration_seconds: Positive
    shocked_price_usd_micros: Positive
    minimum_settlement_price_usd_micros: Positive
    recovered_price_usd_micros: Positive


class Delay(Model):
    start_offset_seconds: Nat
    baseline_confirmation_seconds: Positive
    stressed_confirmation_seconds: Positive
    observation_deadline_seconds: Nat


class Outage(Model):
    start_offset_seconds: Nat
    outage_seconds: Positive
    primary_rpc_failure_bps: Bps
    fallback_rpc_failure_bps: Bps
    request_timeout_seconds: Positive
    primary_attempt_limit: Annotated[int, Field(ge=1, le=100)]
    retry_backoff_seconds: Nat
    fallback_confirmation_seconds: Positive

    @model_validator(mode="after")
    def supported_fault_shape(self) -> "Outage":
        if self.primary_rpc_failure_bps != 10000 or self.fallback_rpc_failure_bps != 0:
            raise ValueError("This deterministic model requires complete primary loss and healthy fallback")
        return self


class Run(Model):
    total_obligations: int
    total_liability: Decimal
    metrics: dict[str, Metric]


def _record_confirmations(ids: Iterable[str], *, repeat_delivery: bool) -> tuple[int, int]:
    settlement_ledger: list[str] = []
    settled: set[str] = set()
    for key in ids:
        for _ in range(2 if repeat_delivery else 1):
            if key not in settled:
                settled.add(key)
                settlement_ledger.append(key)
    counts = Counter(settlement_ledger)
    return len(settlement_ledger), sum(count - 1 for count in counts.values())


def evaluate(rows: Iterable[Mapping[str, object]], *, asset: Asset,
             scenario_id: str, parameters: Mapping[str, object]) -> Run:
    with localcontext(_CONTEXT):
        obligations = tuple(Obligation.model_validate(row) for row in rows)
        ids = tuple(obligation.obligation_id for obligation in obligations)
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate obligation ID")
        liability = sum((obligation.amount_usdc for obligation in obligations), Decimal(0)).quantize(_SCALE)
        metrics: dict[str, Metric]
        if scenario_id == "depeg":
            shock = Depeg.model_validate(parameters)
            reference = Decimal(asset.reference_price_usd_micros)
            drawdown = max(Decimal(0), (reference - shock.shocked_price_usd_micros) * 10000 / reference)
            metrics = {
                "price_drawdown_bps": int(drawdown.quantize(Decimal(1))),
                "settlement_policy_during_shock": "hold" if shock.shocked_price_usd_micros < shock.minimum_settlement_price_usd_micros else "resume",
                "settlement_policy_after_recovery": "hold" if shock.recovered_price_usd_micros < shock.minimum_settlement_price_usd_micros else "resume",
            }
        elif scenario_id == "settlement_delay":
            delay = Delay.model_validate(parameters)
            if delay.stressed_confirmation_seconds < delay.baseline_confirmation_seconds:
                raise ValueError("Stressed confirmation cannot precede the baseline")
            settled_at = delay.start_offset_seconds + delay.stressed_confirmation_seconds
            accepted, duplicates = _record_confirmations(ids, repeat_delivery=True)
            if accepted != len(ids):
                raise RuntimeError("Settlement ledger is incomplete")
            metrics = {
                "state_at_observation_deadline": "pending_confirmation" if delay.observation_deadline_seconds < settled_at else "settled",
                "state_at_stressed_confirmation": "settled",
                "duplicate_settlements": duplicates,
            }
        elif scenario_id == "rpc_outage":
            outage = Outage.model_validate(parameters)
            elapsed = 0
            failures = 0
            while failures < outage.primary_attempt_limit and elapsed < outage.outage_seconds:
                elapsed += outage.request_timeout_seconds
                failures += 1
                if failures < outage.primary_attempt_limit:
                    elapsed += outage.retry_backoff_seconds
            if failures < outage.primary_attempt_limit:
                raise ValueError("Outage recovers before the modeled failover; no fallback start exists")
            fallback_at = outage.start_offset_seconds + elapsed
            accepted, duplicates = _record_confirmations(ids, repeat_delivery=True)
            if accepted != len(ids):
                raise RuntimeError("Settlement ledger is incomplete")
            metrics = {
                "primary_failures_before_fallback": failures,
                "fallback_start_offset_seconds": fallback_at,
                "settled_at_offset_seconds": fallback_at + outage.fallback_confirmation_seconds,
                "duplicate_settlements": duplicates,
            }
        else:
            raise ValueError(f"Unknown local scenario: {scenario_id}")
        return Run(total_obligations=len(ids), total_liability=liability, metrics=metrics)
