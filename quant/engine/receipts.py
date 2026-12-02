import hashlib
import hmac
import json
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

GENESIS = "0" * 64


def canonical(value: object) -> bytes:
    def convert(item: object) -> object:
        if isinstance(item, Decimal):
            if not item.is_finite():
                raise ValueError("Nonfinite number")
            return format(item, "f")
        if isinstance(item, datetime):
            if item.tzinfo is None:
                raise ValueError("Naive timestamp")
            return item.astimezone(UTC).isoformat()
        raise TypeError(f"Unsupported receipt value: {type(item).__name__}")

    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
        default=convert,
    ).encode("utf-8")


def seal(payload: dict[str, Any], previous: str = GENESIS) -> str:
    if len(previous) != 64:
        raise ValueError("Invalid previous hash")
    bytes.fromhex(previous)
    return hashlib.sha256(previous.encode("ascii") + b":" + canonical(payload)).hexdigest()


def verify_chain(rows: list[dict[str, Any]]) -> bool:
    previous = GENESIS
    for row in rows:
        if row["prev_hash"] != previous or not hmac.compare_digest(
            seal(row["envelope"], previous), row["sha256_hash"]
        ):
            return False
        previous = row["sha256_hash"]
    return True
