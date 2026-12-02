from dataclasses import dataclass
from datetime import datetime
from typing import Any

from .common import D, DomainError, decimal, utc


def event_study(events: list[dict[str, Any]]) -> dict[str, Any]:
    if not events or len({r["id"] for r in events}) != len(events):
        raise DomainError("Unique matched events required")
    excess = []
    for row in events:
        if utc(str(row["available_at"])) > utc(str(row["entry_at"])):
            raise DomainError("Event information arrived after assumed entry")
        if utc(str(row["entry_at"])) >= utc(str(row["exit_at"])):
            raise DomainError("Invalid evaluation horizon")
        excess.append(
            decimal(row["event_return"])
            - decimal(row["control_return"])
            - decimal(row["cost_difference"])
        )
    return {
        "n": len(events),
        "mean_net_excess_return": str(sum(excess, D(0)) / D(len(excess))),
        "positive_fraction": str(D(sum(v > 0 for v in excess)) / D(len(excess))),
        "causal_effect_established": False,
        "warning": "Results depend on supplied matched controls and costs; selection and repeated-testing bias require separate assessment.",
    }


@dataclass(frozen=True)
class Frame:
    sequence: int
    received_at: datetime
    observed_at: datetime
    payload_id: str


def feed_checks(frames: list[Frame], as_of: datetime, max_age_seconds: int) -> dict[str, Any]:
    if max_age_seconds < 0:
        raise DomainError("Negative feed age policy")
    problems = []
    if not frames:
        problems.append("missing_feed")
    seen = set()
    last = None
    for frame in frames:
        if frame.payload_id in seen:
            problems.append("duplicate_message")
        seen.add(frame.payload_id)
        if last is not None and frame.sequence != last + 1:
            problems.append("sequence_gap_or_reorder")
        if utc(frame.observed_at) > utc(frame.received_at):
            problems.append("future_source_clock")
        if utc(frame.received_at) > utc(as_of):
            problems.append("future_receipt")
        last = frame.sequence
    if (
        frames
        and (utc(as_of) - max(utc(f.received_at) for f in frames)).total_seconds() > max_age_seconds
    ):
        problems.append("stale_feed")
    return {
        "usable": not problems,
        "problems": sorted(set(problems)),
        "automatic_execution_allowed": False,
    }


def question_proposals(coverage: dict[str, Any], remaining_budget: str) -> list[dict[str, Any]]:
    budget = decimal(remaining_budget)
    if budget < 0:
        raise DomainError("Negative research budget")
    templates = [
        (
            "missing_options",
            "Does adding options evidence improve paired forecast scoring?",
            "paired_ablation",
            D("1"),
        ),
        (
            "forecast_deterioration",
            "Does recent calibration remain within the registered tolerance?",
            "rolling_brier",
            D("0.25"),
        ),
        (
            "liquidity_fragility",
            "At which tested depth reductions does the thesis fail?",
            "reverse_stress_grid",
            D("0.50"),
        ),
        (
            "source_disagreement",
            "Which observed sources disagree after timestamp alignment?",
            "aligned_source_comparison",
            D("0.10"),
        ),
    ]
    output = []
    reserved = D(0)
    for flag, hypothesis, method, cost in templates:
        if coverage.get(flag) is True and reserved + cost <= budget:
            output.append(
                {
                    "hypothesis": hypothesis,
                    "method": method,
                    "estimated_cost": str(cost),
                    "required_source_ids": [],
                    "stopping_condition": "One bounded run; stop on missing rights/data or exhausted reservation",
                    "cost_basis": "Configurable planning estimates; no provider pricing or spend inferred",
                }
            )
            reserved += cost
    return output


def disclosure(publication: dict[str, Any], conflicts: list[dict[str, Any]]) -> dict[str, Any]:
    applicable = [r for r in conflicts if r["scope"] in ("all", publication.get("scope"))]
    acknowledged = set(publication.get("disclosed_conflict_ids", []))
    missing = [r["id"] for r in applicable if r["id"] not in acknowledged]
    return {
        "publication_permitted": not missing,
        "missing_disclosures": missing,
        "relationship_accuracy_verified": False,
    }


def retention_inventory(
    resources: list[dict[str, Any]], backups_present: bool, third_party_processors: list[str]
) -> dict[str, Any]:
    return {
        "local_resource_count": len(resources),
        "backups_present": backups_present,
        "third_party_processors": third_party_processors,
        "local_delete_supported": False,
        "request_scope": "Research lifecycle records are append-only; use approved whole-database or production retention procedures.",
        "global_erasure_verified": False,
    }
