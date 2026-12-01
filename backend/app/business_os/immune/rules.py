"""Normalize scalar CSV/provider fields before evaluating operational rules."""
from collections.abc import Iterable, Mapping
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


class Record(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True, allow_inf_nan=False)
    record_type: Literal["lead", "task", "work_order", "invoice", "source"]
    record_id: str = Field(min_length=1)
    tenant_id: str = Field(min_length=1)
    status: str
    source_synced_at: AwareDatetime | None = None
    last_activity_at: AwareDatetime | None = None
    due_at: AwareDatetime | None = None
    assignee_role: str | None = None
    amount_due_usd: Decimal | None = None
    snoozed_until: AwareDatetime | None = None


class Finding(BaseModel):
    model_config = ConfigDict(frozen=True)
    tenant_id: str
    record_id: str
    rule: str
    outcome: Literal["alert", "suppressed", "source_health_only"]


class Evaluation(BaseModel):
    model_config = ConfigDict(frozen=True)
    issues: tuple[Finding, ...]
    source_health: tuple[Finding, ...]


def _business_rule(record: Record, as_of: datetime) -> str | None:
    overdue = record.due_at is not None and record.due_at < as_of
    if record.record_type == "lead" and record.status == "open":
        if record.last_activity_at is not None and as_of - record.last_activity_at >= timedelta(days=7):
            return "stale_lead"
    if record.record_type == "task" and record.status == "open" and overdue:
        return "overdue_task"
    if record.record_type == "work_order" and record.status == "ready" and not record.assignee_role:
        return "unassigned_work_order"
    if record.record_type == "invoice" and record.status == "unpaid" and overdue:
        if record.amount_due_usd is not None and record.amount_due_usd > 0:
            return "unpaid_invoice_exception"
    return None


def evaluate(records: Iterable[Mapping[str, object]], *, as_of: datetime) -> Evaluation:
    if as_of.utcoffset() is None:
        raise ValueError("as_of must be timezone-aware")
    issues: list[Finding] = []
    health: list[Finding] = []
    for raw in records:
        if isinstance(raw.get("amount_due_usd"), float):
            raise ValueError("Use a Decimal or decimal string for amount_due_usd")
        record = Record.model_validate({
            key: (value.strip() or None) if isinstance(value, str) else value
            for key, value in raw.items()
        })
        if record.record_type == "source":
            if record.source_synced_at is None:
                raise ValueError("A source requires source_synced_at")
            if as_of - record.source_synced_at >= timedelta(hours=24):
                health.append(Finding(tenant_id=record.tenant_id, record_id=record.record_id,
                                      rule="stale_source", outcome="source_health_only"))
            continue
        rule = _business_rule(record, as_of)
        if rule is not None:
            snoozed = record.snoozed_until is not None and record.snoozed_until > as_of
            issues.append(Finding(tenant_id=record.tenant_id, record_id=record.record_id,
                                  rule=rule, outcome="suppressed" if snoozed else "alert"))
    return Evaluation(issues=tuple(issues), source_health=tuple(health))
