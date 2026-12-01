"""OS7 Proof-of-Results: searchable receipts, failed/unverified queue, and recovery suggestions."""
from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.models import ActionRequestRecord, EvidenceRecord, ReceiptRecord


def _recovery_suggestion(state: str) -> str:
    if state == "unverified":
        return "Re-run read-only verification against authoritative system before retrying."
    if state == "failed":
        return "Inspect error detail and dead-letter queue; fix root cause before new ActionRequest."
    if state == "expired":
        return "Request fresh approval with current policy version and payload hash."
    if state == "rejected":
        return "Check role permissions, entitlement, or policy change."
    return "No recovery needed."


def search_os7_receipts(db: Session, tenant_id: str, *, state_filter: str | None = None) -> dict[str, Any]:
    actions = db.execute(
        select(ActionRequestRecord).where(ActionRequestRecord.tenant_id == tenant_id)
    ).scalars().all()
    receipts_by_action = {
        r.action_id: r
        for r in db.execute(select(ReceiptRecord).where(ReceiptRecord.tenant_id == tenant_id)).scalars().all()
    }
    evidence_by_action = {
        e.action_id: e
        for e in db.execute(select(EvidenceRecord).where(EvidenceRecord.tenant_id == tenant_id)).scalars().all()
    }

    items = []
    recovery_queue = []
    for a in actions:
        if state_filter and a.state != state_filter:
            continue
        r = receipts_by_action.get(a.id)
        e = evidence_by_action.get(a.id)
        entry = {
            "action_id": a.id,
            "target": a.target,
            "state": a.state,
            "receipt_id": r.id if r else None,
            "bundle_hash": r.bundle_hash if r else None,
            "evidence_result": e.result if e else None,
            "recovery_suggestion": _recovery_suggestion(a.state),
        }
        items.append(entry)
        if a.state in {"unverified", "failed", "expired", "rejected", "reconciliation_required"}:
            recovery_queue.append(entry)

    return {"items": items, "recovery_queue": recovery_queue}
