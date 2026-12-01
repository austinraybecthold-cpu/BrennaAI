"""
Core typed interfaces — BrennaAI platform
These are the non-negotiable contracts. Do not redesign without an ADR.
"""

from __future__ import annotations
from enum import Enum
from typing import Any, Optional, Protocol, runtime_checkable
from datetime import UTC, datetime
from decimal import Decimal
from pydantic import AwareDatetime, BaseModel, Field, model_validator
import uuid


# ---------------------------------------------------------------------------
# Action + Approval
# ---------------------------------------------------------------------------

class ProductKey(str, Enum):
    MARKET = "market"
    TREASURY = "treasury"
    BUSINESS_OS = "business_os"


def utc_now() -> datetime:
    return datetime.now(UTC)


class SideEffectClass(str, Enum):
    INTERNAL_REVERSIBLE = "internal_reversible"
    MESSAGE = "message"
    PURCHASE = "purchase"
    PERSONNEL_OR_INSURANCE = "personnel_or_insurance"
    CONTRACT = "contract"
    MONEY_MOVEMENT = "money_movement"


class ActionState(str, Enum):
    PROPOSED = "proposed"
    AWAITING_APPROVAL = "awaiting_approval"
    QUEUED = "queued"
    RUNNING = "running"
    ACKNOWLEDGED = "acknowledged"
    INDEPENDENTLY_VERIFIED = "independently_verified"
    REJECTED = "rejected"
    EXPIRED = "expired"
    UNVERIFIED = "unverified"
    FAILED = "failed"
    COMPENSATING = "compensating"
    REVERSED = "reversed"
    RECONCILIATION_REQUIRED = "reconciliation_required"


class ActionRequest(BaseModel):
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    tenant_id: uuid.UUID
    product: ProductKey
    actor_id: uuid.UUID
    target: str
    payload: dict[str, Any]
    purpose: str
    side_effect_class: SideEffectClass
    idempotency_key: str = Field(min_length=1, max_length=128)
    expires_at: Optional[AwareDatetime] = None
    state: ActionState = ActionState.PROPOSED
    payload_hash: Optional[str] = None    # canonical hash bound at approval
    created_at: AwareDatetime = Field(default_factory=utc_now)


class Approval(BaseModel):
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    action_id: uuid.UUID
    principal_id: uuid.UUID
    payload_hash: str
    source_versions: dict[str, str]
    policy_version: str
    expires_at: AwareDatetime
    created_at: AwareDatetime = Field(default_factory=utc_now)


# ---------------------------------------------------------------------------
# Evidence / Proof
# ---------------------------------------------------------------------------

class VerificationResult(str, Enum):
    VERIFIED = "verified"
    UNVERIFIED = "unverified"
    FAILED = "failed"
    PARTIAL = "partial"


class Evidence(BaseModel):
    product: ProductKey
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    tenant_id: uuid.UUID
    action_id: Optional[uuid.UUID] = None
    authoritative_reference: str
    verification_method: str
    result: VerificationResult
    observed_at: AwareDatetime
    coverage_notes: Optional[str] = None
    verifier_version: str
    limitations: list[str] = Field(default_factory=list)


class Receipt(BaseModel):
    product: ProductKey
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    tenant_id: uuid.UUID
    action_id: uuid.UUID
    authorization_ids: list[uuid.UUID]
    source_snapshots: dict[str, Any]
    provider_acknowledgment: Optional[dict[str, Any]] = None
    evidence_ids: list[uuid.UUID]
    cost: Optional[Decimal] = None
    reversible: bool = False
    created_at: AwareDatetime = Field(default_factory=utc_now)


@runtime_checkable
class Verifier(Protocol):
    """Domain verifier. Must read the authoritative system after execution."""
    def verify(self, action: ActionRequest, acknowledgment: dict[str, Any]) -> Evidence:
        ...


# ---------------------------------------------------------------------------
# Cross-product Grant
# ---------------------------------------------------------------------------

class CrossProductGrant(BaseModel):
    id: uuid.UUID = Field(default_factory=uuid.uuid4)
    tenant_id: uuid.UUID
    source_record_id: str
    source_version: str
    permitted_fields: list[str] = Field(min_length=1)
    purpose: str
    source_product: ProductKey
    target_product: ProductKey
    authorized_actor_id: uuid.UUID
    expires_at: Optional[AwareDatetime] = None
    revoked_at: Optional[AwareDatetime] = None
    created_at: AwareDatetime = Field(default_factory=utc_now)

    @model_validator(mode="after")
    def validate_scope(self) -> CrossProductGrant:
        if self.source_product == self.target_product:
            raise ValueError("Cross-product grants require distinct products")
        return self

    def is_active(self, at: datetime) -> bool:
        """Check the time window only. Callers must enforce scope and access."""
        if at.utcoffset() is None:
            raise ValueError("Grant check requires an aware clock")
        return self.revoked_at is None and (
            self.expires_at is None or at < self.expires_at
        )


# ---------------------------------------------------------------------------
# Entitlements
# ---------------------------------------------------------------------------

class EntitlementCheck(BaseModel):
    tenant_id: uuid.UUID
    product: ProductKey
    feature: Optional[str] = None
    active: bool
    reason: Optional[str] = None


# ---------------------------------------------------------------------------
# Model Gateway
# ---------------------------------------------------------------------------

class ModelRequest(BaseModel):
    tenant_id: uuid.UUID
    product: ProductKey
    purpose: str
    messages: list[dict[str, Any]]
    tools_allowed: list[str] = Field(default_factory=list)
    max_tokens: Optional[int] = Field(default=None, gt=0)
    idempotency_key: str = Field(min_length=1, max_length=128)


class ModelResponse(BaseModel):
    content: str
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    usage: dict[str, int]
    model: str
    provider: str
    latency_ms: int


class Subscription(BaseModel):
    tenant_id: uuid.UUID
    product: ProductKey
    provider_subscription_id: str
    provider_status: str
    access_until: AwareDatetime | None = None
    last_reconciled_at: AwareDatetime


class ModelGateway(Protocol):
    async def complete(self, request: ModelRequest) -> ModelResponse:
        """Apply server-derived scope, budget, provider and tool policy."""
        ...


ACTION_TRANSITIONS: dict[ActionState, frozenset[ActionState]] = {
    ActionState.PROPOSED: frozenset({ActionState.AWAITING_APPROVAL, ActionState.QUEUED, ActionState.REJECTED, ActionState.EXPIRED}),
    ActionState.AWAITING_APPROVAL: frozenset({ActionState.QUEUED, ActionState.REJECTED, ActionState.EXPIRED}),
    ActionState.QUEUED: frozenset({ActionState.RUNNING, ActionState.EXPIRED, ActionState.REJECTED}),
    ActionState.RUNNING: frozenset({ActionState.ACKNOWLEDGED, ActionState.FAILED, ActionState.RECONCILIATION_REQUIRED}),
    ActionState.ACKNOWLEDGED: frozenset({ActionState.INDEPENDENTLY_VERIFIED, ActionState.UNVERIFIED, ActionState.RECONCILIATION_REQUIRED}),
    ActionState.UNVERIFIED: frozenset({ActionState.INDEPENDENTLY_VERIFIED, ActionState.RECONCILIATION_REQUIRED}),
    ActionState.INDEPENDENTLY_VERIFIED: frozenset({ActionState.COMPENSATING, ActionState.RECONCILIATION_REQUIRED}),
    ActionState.COMPENSATING: frozenset({ActionState.REVERSED, ActionState.RECONCILIATION_REQUIRED}),
    ActionState.RECONCILIATION_REQUIRED: frozenset({ActionState.ACKNOWLEDGED, ActionState.FAILED, ActionState.COMPENSATING, ActionState.REVERSED}),
}


def require_allowed_transition(current: ActionState, next_state: ActionState) -> None:
    """Check the transition graph. Authorization and evidence are separate guards."""
    if next_state not in ACTION_TRANSITIONS.get(current, ()):
        raise ValueError(f"Invalid transition: {current.value} to {next_state.value}")
