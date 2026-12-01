"""OS1 Business Immune System: scoped ingest, deterministic rules, suppression, and source health."""
from __future__ import annotations

import csv
import io
from datetime import UTC, datetime, timedelta
from typing import Any

from pydantic import BaseModel, Field


class ImmuneFinding(BaseModel):
    record_id: str
    record_type: str
    rule: str
    outcome: str  # "alert" | "suppressed" | "source_health_only"
    detail: str


class ImmuneEvaluationResult(BaseModel):
    alerts: list[ImmuneFinding] = Field(default_factory=list)
    suppressed: list[ImmuneFinding] = Field(default_factory=list)
    source_health: list[ImmuneFinding] = Field(default_factory=list)


def _parse_dt(val: str) -> datetime:
    dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def evaluate_immune_csv(csv_text: str) -> ImmuneEvaluationResult:
    """Evaluate CSV records using 7-day lead inactivity and 24-hour source freshness rules."""
    reader = csv.DictReader(io.StringIO(csv_text))
    result = ImmuneEvaluationResult()
    for row in reader:
        rtype = row["record_type"].strip()
        rid = row["record_id"].strip()
        as_of = _parse_dt(row["as_of"])
        synced_at = _parse_dt(row["source_synced_at"])

        if rtype == "source":
            if as_of - synced_at > timedelta(hours=24):
                result.source_health.append(
                    ImmuneFinding(
                        record_id=rid,
                        record_type=rtype,
                        rule="stale_source",
                        outcome="source_health_only",
                        detail="Source sync older than 24 hours",
                    )
                )
            continue

        snoozed_raw = (row.get("snoozed_until") or "").strip()
        is_suppressed = bool(snoozed_raw and _parse_dt(snoozed_raw) > as_of)

        rule: str | None = None
        detail = ""
        if rtype == "lead" and row["status"] == "open":
            last_act = _parse_dt(row["last_activity_at"])
            if as_of - last_act > timedelta(days=7):
                rule = "stale_lead"
                detail = "Lead inactive for more than 7 days"
        elif rtype == "task" and row["status"] == "open":
            due_at = _parse_dt(row["due_at"])
            if as_of > due_at:
                rule = "overdue_task"
                detail = "Task past due_at"
        elif rtype == "work_order" and row["status"] == "ready":
            if not (row.get("assignee_role") or "").strip():
                rule = "unassigned_work_order"
                detail = "Ready work order has no assignee_role"
        elif rtype == "invoice" and row["status"] == "unpaid":
            due_at = _parse_dt(row["due_at"])
            if as_of > due_at or (row.get("reconciliation_status") or "").strip() == "payment_missing":
                rule = "unpaid_invoice_exception"
                detail = "Unpaid overdue invoice with missing payment"

        if rule is not None:
            finding = ImmuneFinding(
                record_id=rid,
                record_type=rtype,
                rule=rule,
                outcome="suppressed" if is_suppressed else "alert",
                detail=detail,
            )
            if is_suppressed:
                result.suppressed.append(finding)
            else:
                result.alerts.append(finding)
    return result
