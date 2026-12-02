import hashlib
import json
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

D = Decimal
ZERO_HASH = "0" * 64


class DomainError(ValueError):
    """Input or state violates the research contract."""


class Forbidden(PermissionError):
    """Access or data-use rights are insufficient."""


class Conflict(RuntimeError):
    """Concurrent update or incompatible lifecycle transition."""


class NotFound(LookupError):
    """Resource does not exist in the authenticated tenant."""


def decimal(value: object) -> Decimal:
    if isinstance(value, (float, bool)) or not isinstance(value, (str, int, Decimal)):
        raise DomainError("Financial numbers require finite decimal strings, integers or Decimal")
    try:
        number = D(value)
    except InvalidOperation as exc:
        raise DomainError("Invalid decimal") from exc
    if not number.is_finite():
        raise DomainError("Nonfinite decimal")
    return number


def utc(value: datetime | str) -> datetime:
    stamp = (
        datetime.fromisoformat(value.replace("Z", "+00:00")) if isinstance(value, str) else value
    )
    if stamp.tzinfo is None or stamp.utcoffset() is None:
        raise DomainError("Timezone-aware timestamp required")
    return stamp.astimezone(UTC)


def now() -> datetime:
    return datetime.now(UTC)


def canonical(value: Any) -> str:
    def normalize(item: Any) -> Any:
        if isinstance(item, float):
            raise DomainError("Binary floats cannot enter the evidence ledger")
        if isinstance(item, Decimal):
            return format(decimal(item), "f")
        if isinstance(item, datetime):
            return utc(item).isoformat()
        if isinstance(item, dict):
            if not all(isinstance(k, str) for k in item):
                raise DomainError("JSON keys must be strings")
            return {k: normalize(v) for k, v in item.items()}
        if isinstance(item, (list, tuple)):
            return [normalize(v) for v in item]
        if item is None or isinstance(item, (str, int, bool)):
            return item
        raise DomainError("Unsupported evidence value")

    return json.dumps(
        normalize(value), sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    )


def digest(value: Any) -> str:
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def identifier(value: str) -> str:
    if (
        not value
        or len(value) > 128
        or any(
            c not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-.:/"
            for c in value
        )
    ):
        raise DomainError("Invalid identifier")
    return value
