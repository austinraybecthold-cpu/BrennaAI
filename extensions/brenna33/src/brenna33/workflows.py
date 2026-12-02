from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from .common import D, DomainError, decimal, utc


@dataclass(frozen=True)
class CandidateInformation:
    name: str
    expected_entropy_reduction: Decimal
    acquisition_cost: Decimal
    delivery_seconds: int
    usable: bool = True


def rank_information(
    candidates: list[CandidateInformation], deadline_seconds: int, budget: Decimal
) -> list[dict[str, Any]]:
    if deadline_seconds < 0 or decimal(budget) < 0:
        raise DomainError("Invalid information budget")
    result = []
    for c in candidates:
        reduction, cost = decimal(c.expected_entropy_reduction), decimal(c.acquisition_cost)
        if reduction < 0 or cost < 0 or c.delivery_seconds < 0:
            raise DomainError("Invalid candidate estimate")
        if c.usable and c.delivery_seconds <= deadline_seconds and cost <= budget:
            # Rank only supplied estimates; never claim a learned causal information value.
            utility = reduction / (D(1) + cost)
            result.append(
                {
                    "name": c.name,
                    "priority_score": str(utility),
                    "cost": str(cost),
                    "basis": "Operator-supplied information-gain estimates",
                }
            )
    return sorted(result, key=lambda c: decimal(c["priority_score"]), reverse=True)


def alert_policy(
    probability: Decimal, false_alarm_cost: Decimal, miss_cost: Decimal
) -> dict[str, Any]:
    p, a, m = decimal(probability), decimal(false_alarm_cost), decimal(miss_cost)
    if not 0 <= p <= 1 or min(a, m) < 0 or a + m == 0:
        raise DomainError("Invalid alert loss inputs")
    threshold = a / (a + m)
    return {
        "notify": p >= threshold,
        "threshold": str(threshold),
        "expected_false_alarm_loss": str((D(1) - p) * a),
        "expected_miss_loss": str(p * m),
        "assumption": "Calibrated supplied event probability and declared research interruption/miss costs; not a trade recommendation",
    }


def material_changes(
    previous: dict[str, Decimal], current: dict[str, Decimal], thresholds: dict[str, Decimal]
) -> list[dict[str, str]]:
    result = []
    for metric, threshold in thresholds.items():
        if decimal(threshold) < 0:
            raise DomainError("Negative materiality threshold")
        if metric not in previous or metric not in current:
            result.append({"metric": metric, "status": "coverage_changed"})
            continue
        delta = decimal(current[metric]) - decimal(previous[metric])
        if abs(delta) >= decimal(threshold):
            result.append({"metric": metric, "status": "material_change", "delta": str(delta)})
    return result


def blind_replay(rows: list[dict[str, Any]], cutoff: datetime) -> list[dict[str, Any]]:
    prohibited = {"future_price", "outcome", "next_return", "label", "resolution", "hindsight_note"}

    def clean(value: Any) -> Any:
        if isinstance(value, dict):
            return {k: clean(v) for k, v in value.items() if k not in prohibited}
        if isinstance(value, list):
            return [clean(v) for v in value]
        return value

    return [dict(clean(row)) for row in rows if utc(str(row["available_at"])) <= utc(cutoff)]


def search_failures(cases: list[dict[str, Any]], tags: set[str]) -> list[dict[str, Any]]:
    if not tags:
        return []
    result = []
    for case in cases:
        observed = set(case.get("tags", []))
        shared = observed & tags
        if shared:
            union = observed | tags
            result.append(
                {
                    "case_id": case["id"],
                    "similarity": str(D(len(shared)) / D(len(union))),
                    "shared_tags": sorted(shared),
                    "causal_equivalence": False,
                }
            )
    return sorted(result, key=lambda c: decimal(c["similarity"]), reverse=True)


def agent_comparison(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Paired evidence-grade metrics supplied by graders, with deterministic aggregation."""
    required = {"case_id", "workflow", "correct", "unsupported_claims", "latency_ms", "cost_usd"}
    groups: dict[str, list[dict[str, Any]]] = {}
    seen = set()
    for record in records:
        if not required <= record.keys():
            raise DomainError("Incomplete evaluation record")
        key = (record["case_id"], record["workflow"])
        if key in seen:
            raise DomainError("Duplicate evaluated case/workflow")
        seen.add(key)
        if (
            not isinstance(record["correct"], bool)
            or int(record["unsupported_claims"]) < 0
            or int(record["latency_ms"]) < 0
            or decimal(record["cost_usd"]) < 0
        ):
            raise DomainError("Invalid grader observation")
        groups.setdefault(str(record["workflow"]), []).append(record)
    if not groups:
        raise DomainError("No evaluation records")
    universes = [{r["case_id"] for r in g} for g in groups.values()]
    if any(u != universes[0] for u in universes):
        raise DomainError("Workflows must evaluate the identical cases")
    output = {}
    for workflow, group in groups.items():
        n = D(len(group))
        output[workflow] = {
            "n": len(group),
            "accuracy": str(D(sum(r["correct"] for r in group)) / n),
            "unsupported_claims": sum(int(r["unsupported_claims"]) for r in group),
            "mean_latency_ms": str(D(sum(int(r["latency_ms"]) for r in group)) / n),
            "total_cost_usd": str(sum((decimal(r["cost_usd"]) for r in group), D(0))),
        }
    return {"workflows": output, "independent_review_established": False}


def resolve_numeric(
    target_at: datetime,
    observations: list[dict[str, Any]],
    operator: str,
    threshold: Decimal,
    max_lag_seconds: int = 60,
) -> dict[str, Any]:
    if max_lag_seconds < 0:
        raise DomainError("Negative observation lag")
    eligible = [
        r
        for r in observations
        if 0 <= (utc(str(r["observed_at"])) - utc(target_at)).total_seconds() <= max_lag_seconds
    ]
    if not eligible:
        return {"state": "unresolved", "reason": "missing_horizon_coverage"}
    row = min(eligible, key=lambda r: utc(str(r["observed_at"])))
    value, level = decimal(row["value"]), decimal(threshold)
    ops = {"gt": value > level, "gte": value >= level, "lt": value < level, "lte": value <= level}
    if operator not in ops:
        raise DomainError("Unsupported resolution operator")
    return {
        "state": "resolved",
        "outcome": int(ops[operator]),
        "observation_id": row["id"],
        "value": str(value),
    }
