"""Shared ActionRequest state machine, approval binding, transactional outbox, and Proof-of-Results."""
from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, Callable

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.interfaces import (
    ActionRequest,
    ActionState,
    ProductKey,
    SideEffectClass,
    VerificationResult,
    Verifier,
    require_allowed_transition,
)
from backend.app.platform.models import (
    ActionRequestRecord,
    ApprovalRecord,
    EvidenceRecord,
    OutboxEvent,
    ReceiptRecord,
    SubscriptionRecord,
    Tenant,
)


def canonical_payload_hash(target: str, payload: dict[str, Any], side_effect_class: str) -> str:
    body = json.dumps({"target": target, "payload": payload, "side_effect_class": side_effect_class}, sort_keys=True)
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def propose_action(
    db: Session,
    *,
    tenant_id: str,
    product: ProductKey,
    actor_id: str,
    target: str,
    payload: dict[str, Any],
    purpose: str,
    side_effect_class: SideEffectClass,
    idempotency_key: str,
) -> ActionRequestRecord:
    p_hash = canonical_payload_hash(target, payload, side_effect_class.value)
    existing = db.execute(
        select(ActionRequestRecord).where(
            ActionRequestRecord.tenant_id == tenant_id,
            ActionRequestRecord.idempotency_key == idempotency_key,
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.payload_hash != p_hash:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Idempotency key conflict")
        return existing

    rec = ActionRequestRecord(
        tenant_id=tenant_id,
        product=product.value,
        actor_id=actor_id,
        target=target,
        payload=payload,
        purpose=purpose,
        side_effect_class=side_effect_class.value,
        idempotency_key=idempotency_key,
        state=ActionState.AWAITING_APPROVAL.value,
        payload_hash=p_hash,
    )
    db.add(rec)
    db.flush()
    return rec


def approve_and_queue_action(
    db: Session,
    *,
    action_id: str,
    tenant_id: str,
    principal_id: str,
    supplied_payload_hash: str,
    source_versions: dict[str, str],
    policy_version: str,
    expires_at: datetime,
) -> tuple[ActionRequestRecord, ApprovalRecord, OutboxEvent]:
    rec = db.execute(
        select(ActionRequestRecord).where(ActionRequestRecord.id == action_id, ActionRequestRecord.tenant_id == tenant_id)
    ).scalar_one_or_none()
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ActionRequest not found")
    if rec.payload_hash != supplied_payload_hash:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Approval payload digest mismatch")
    require_allowed_transition(ActionState(rec.state), ActionState.QUEUED)

    approval = ApprovalRecord(
        tenant_id=tenant_id,
        action_id=rec.id,
        principal_id=principal_id,
        payload_hash=rec.payload_hash,
        source_versions=source_versions,
        policy_version=policy_version,
        expires_at=expires_at,
    )
    rec.state = ActionState.QUEUED.value
    rec.expires_at = expires_at
    rec.version += 1
    outbox = OutboxEvent(tenant_id=tenant_id, action_id=rec.id, product=rec.product, status="pending")
    db.add(approval)
    db.add(outbox)
    db.flush()
    return rec, approval, outbox


def execute_outbox_event(
    db: Session,
    *,
    outbox_id: str,
    executor: Callable[[ActionRequestRecord], dict[str, Any]],
    verifier: Verifier,
    now: datetime | None = None,
) -> ReceiptRecord | None:
    """Recheck authority at the execution boundary, execute, verify read-back, and emit receipt."""
    ts = now or datetime.now(UTC)
    outbox = db.execute(select(OutboxEvent).where(OutboxEvent.id == outbox_id)).scalar_one_or_none()
    if outbox is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Outbox event not found")

    rec = db.execute(select(ActionRequestRecord).where(ActionRequestRecord.id == outbox.action_id)).scalar_one()
    approval = db.execute(
        select(ApprovalRecord).where(ApprovalRecord.action_id == rec.id).order_by(ApprovalRecord.created_at.desc())
    ).scalar_one_or_none()
    tenant = db.execute(select(Tenant).where(Tenant.id == rec.tenant_id)).scalar_one()
    sub = db.execute(
        select(SubscriptionRecord).where(
            SubscriptionRecord.tenant_id == rec.tenant_id, SubscriptionRecord.product == rec.product
        )
    ).scalar_one_or_none()

    # Execution-boundary authority rechecks
    if approval is None or ts >= _utc(approval.expires_at):
        rec.state = ActionState.EXPIRED.value
        outbox.status = "blocked_expired"
        db.flush()
        return None
    if tenant.policy_version != approval.policy_version or tenant.paused:
        rec.state = ActionState.REJECTED.value
        outbox.status = "blocked_policy_changed"
        db.flush()
        return None
    if sub is None or sub.provider_status != "active":
        rec.state = ActionState.REJECTED.value
        outbox.status = "blocked_entitlement_revoked"
        db.flush()
        return None

    require_allowed_transition(ActionState(rec.state), ActionState.RUNNING)
    rec.state = ActionState.RUNNING.value
    outbox.attempts += 1
    db.flush()

    ack = executor(rec)
    require_allowed_transition(ActionState.RUNNING, ActionState.ACKNOWLEDGED)
    rec.state = ActionState.ACKNOWLEDGED.value
    db.flush()

    action_model = ActionRequest(
        id=uuid.UUID(rec.id),
        tenant_id=uuid.UUID(rec.tenant_id),
        product=ProductKey(rec.product),
        actor_id=uuid.UUID(rec.actor_id),
        target=rec.target,
        payload=rec.payload,
        purpose=rec.purpose,
        side_effect_class=SideEffectClass(rec.side_effect_class),
        idempotency_key=rec.idempotency_key,
        expires_at=_utc(rec.expires_at) if rec.expires_at else None,
        state=ActionState(rec.state),
        payload_hash=rec.payload_hash,
        created_at=_utc(rec.created_at),
    )
    ev = verifier.verify(action_model, ack)
    ev_rec = EvidenceRecord(
        id=str(ev.id),
        tenant_id=rec.tenant_id,
        product=rec.product,
        action_id=rec.id,
        authoritative_reference=ev.authoritative_reference,
        verification_method=ev.verification_method,
        result=ev.result.value,
        observed_at=ev.observed_at,
        coverage_notes=ev.coverage_notes,
        verifier_version=ev.verifier_version,
        limitations=ev.limitations,
    )
    db.add(ev_rec)

    if ev.result == VerificationResult.VERIFIED:
        rec.state = ActionState.INDEPENDENTLY_VERIFIED.value
    else:
        rec.state = ActionState.UNVERIFIED.value

    bundle_body = json.dumps({
        "action_id": rec.id,
        "approval_id": approval.id,
        "evidence_id": ev_rec.id,
        "ack": ack,
        "result": ev.result.value,
    }, sort_keys=True)
    receipt = ReceiptRecord(
        tenant_id=rec.tenant_id,
        product=rec.product,
        action_id=rec.id,
        authorization_ids=[approval.id],
        source_snapshots=approval.source_versions,
        provider_acknowledgment=ack,
        evidence_ids=[ev_rec.id],
        cost=Decimal("0"),
        reversible=rec.side_effect_class == SideEffectClass.INTERNAL_REVERSIBLE.value,
        bundle_hash=hashlib.sha256(bundle_body.encode("utf-8")).hexdigest(),
    )
    outbox.status = "completed"
    db.add(receipt)
    db.flush()
    return receipt
