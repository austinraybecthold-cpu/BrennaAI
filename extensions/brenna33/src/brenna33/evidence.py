from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

from .common import D, DomainError, Forbidden, decimal, digest, utc

Use = Literal["display", "export", "share", "ai", "derived"]


@dataclass(frozen=True)
class Rights:
    license_id: str
    permitted: frozenset[str]
    expires_at: datetime | None = None

    def allows(self, action: str, as_of: datetime) -> bool:
        return bool(
            self.license_id
            and action in self.permitted
            and (self.expires_at is None or utc(as_of) < utc(self.expires_at))
        )


@dataclass(frozen=True)
class Snapshot:
    record_id: str
    tenant: str
    observed_at: datetime
    available_at: datetime
    payload_json: str
    rights: Rights
    reconstructed: bool = False

    def __post_init__(self) -> None:
        import json

        utc(self.observed_at)
        utc(self.available_at)
        if utc(self.available_at) < utc(self.observed_at):
            raise DomainError("Evidence available before observation")
        if not isinstance(json.loads(self.payload_json), dict):
            raise DomainError("Evidence object required")

    @property
    def payload(self) -> dict[str, Any]:
        import json

        return dict(json.loads(self.payload_json))

    @property
    def content_hash(self) -> str:
        return digest(
            {
                "record_id": self.record_id,
                "observed_at": self.observed_at,
                "available_at": self.available_at,
                "payload": self.payload,
                "reconstructed": self.reconstructed,
            }
        )


def authorize(records: list[Snapshot], tenant: str, action: Use, as_of: datetime) -> None:
    if not records:
        raise DomainError("At least one source is required")
    for record in records:
        if record.tenant != tenant or not record.rights.allows(action, as_of):
            raise Forbidden("Source ownership or license does not permit this use")


def as_known(
    records: list[Snapshot], cutoff: datetime, allow_reconstructed: bool = False
) -> list[Snapshot]:
    return [
        r
        for r in records
        if utc(r.available_at) <= utc(cutoff) and (allow_reconstructed or not r.reconstructed)
    ]


def field(payload: dict[str, Any], path: str) -> Any:
    cursor: Any = payload
    if not path or len(path) > 200:
        raise DomainError("Invalid source path")
    try:
        for part in path.split("."):
            cursor = cursor[int(part)] if isinstance(cursor, list) else cursor[part]
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        raise DomainError("Source field unavailable") from exc
    return cursor


def calculate(
    records: dict[str, Snapshot],
    operands: list[tuple[str, str]],
    operation: str,
    tenant: str,
    as_of: datetime,
    expected: str | None = None,
) -> dict[str, Any]:
    if not operands or len(operands) > 32:
        raise DomainError("Provide 1-32 source operands")
    try:
        sources = [records[record_id] for record_id, _ in operands]
    except KeyError as exc:
        raise DomainError("Unknown source") from exc
    authorize(sources, tenant, "derived", as_of)
    if len(as_known(sources, as_of)) != len(sources):
        raise DomainError("Source is future or historically reconstructed")
    values = [decimal(field(records[record_id].payload, path)) for record_id, path in operands]
    if operation == "select" and len(values) == 1:
        value = values[0]
    elif operation == "sum":
        value = sum(values, D(0))
    elif operation == "difference" and len(values) == 2:
        value = values[0] - values[1]
    elif operation == "multiply" and len(values) == 2:
        value = values[0] * values[1]
    elif operation in ("divide", "percent_change") and len(values) == 2:
        divisor = values[1] if operation == "divide" else values[0]
        if divisor == 0:
            raise DomainError("Undefined zero denominator")
        value = (
            values[0] / divisor if operation == "divide" else (values[1] / divisor - D(1)) * D(100)
        )
    else:
        raise DomainError("Operation or arity unsupported")
    if expected is not None and decimal(expected) != value:
        raise DomainError("Claimed numerical value contradicts recorded calculation")
    envelope = {
        "operation": operation,
        "operands": [
            {"record_id": i, "path": p, "source_hash": records[i].content_hash} for i, p in operands
        ],
        "value": str(value),
        "as_of": utc(as_of).isoformat(),
    }
    return envelope | {
        "calculation_hash": digest(envelope),
        "verified_numeric_value": True,
        "semantic_narrative_verified": False,
    }


def quality(
    age_seconds: int,
    max_age: int,
    coverage: D,
    source_agreement: D,
    sequence_gap: bool = False,
    reconstructed: bool = False,
) -> dict[str, Any]:
    coverage, source_agreement = decimal(coverage), decimal(source_agreement)
    if max_age <= 0 or not 0 <= coverage <= 1 or not 0 <= source_agreement <= 1:
        raise DomainError("Invalid quality inputs")
    reasons = []
    if age_seconds < 0:
        reasons.append("future_timestamp")
    if age_seconds > max_age:
        reasons.append("stale")
    if coverage < D("0.95"):
        reasons.append("incomplete_coverage")
    if source_agreement < D("0.8"):
        reasons.append("source_disagreement")
    if sequence_gap:
        reasons.append("sequence_gap")
    if reconstructed:
        reasons.append("historical_reconstruction")
    return {
        "usable": not reasons,
        "reasons": reasons,
        "coverage": str(coverage),
        "source_agreement": str(source_agreement),
        "forecast_confidence": None,
    }
