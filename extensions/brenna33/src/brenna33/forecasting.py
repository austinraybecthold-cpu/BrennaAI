from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from .common import D, DomainError, decimal, utc


@dataclass(frozen=True)
class Forecast:
    case_id: str
    probability: Decimal | None
    outcome: int

    def __post_init__(self) -> None:
        if self.outcome not in (0, 1) or isinstance(self.outcome, bool):
            raise DomainError("Binary resolved outcome required")
        if self.probability is not None and not 0 <= decimal(self.probability) <= 1:
            raise DomainError("Probability outside [0,1]")


def score(forecasts: list[Forecast], bins: int = 10) -> dict[str, Any]:
    if not forecasts or not 1 <= bins <= 100:
        raise DomainError("Provide forecasts and 1-100 bins")
    if len({f.case_id for f in forecasts}) != len(forecasts):
        raise DomainError("Duplicate forecast case")
    valid = [f for f in forecasts if f.probability is not None]
    if not valid:
        return {
            "n": 0,
            "total": len(forecasts),
            "coverage": "0",
            "brier": None,
            "log_loss": None,
            "calibration": [],
        }
    groups: dict[int, list[Forecast]] = defaultdict(list)
    brier = D(0)
    logloss = D(0)
    impossible = 0
    for f in valid:
        p = decimal(f.probability)
        brier += (p - D(f.outcome)) ** 2
        assigned = p if f.outcome else D(1) - p
        if assigned == 0:
            impossible += 1
        else:
            logloss -= assigned.ln()
        groups[min(int(p * bins), bins - 1)].append(f)
    calibration = []
    for index, group in sorted(groups.items()):
        predicted = sum((decimal(f.probability) for f in group), D(0)) / D(len(group))
        actual = D(sum(f.outcome for f in group)) / D(len(group))
        calibration.append(
            {"bin": index, "n": len(group), "predicted": str(predicted), "observed": str(actual)}
        )
    return {
        "n": len(valid),
        "total": len(forecasts),
        "coverage": str(D(len(valid)) / D(len(forecasts))),
        "brier": str(brier / D(len(valid))),
        "log_loss": None if impossible else str(logloss / D(len(valid))),
        "zero_probability_observed_events": impossible,
        "calibration": calibration,
    }


def contribution(baseline: list[Forecast], candidate: list[Forecast]) -> dict[str, Any]:
    a = {f.case_id: f for f in baseline}
    b = {f.case_id: f for f in candidate}
    if len(a) != len(baseline) or len(b) != len(candidate) or a.keys() != b.keys():
        raise DomainError("Identical unique evaluation cases required")
    if any(a[k].outcome != b[k].outcome for k in a):
        raise DomainError("Outcome mismatch")
    paired = [k for k in a if a[k].probability is not None and b[k].probability is not None]
    if not paired:
        raise DomainError("No jointly covered evaluation cases")
    improvement = sum(
        (
            (decimal(a[k].probability) - D(a[k].outcome)) ** 2
            - (decimal(b[k].probability) - D(b[k].outcome)) ** 2
            for k in paired
        ),
        D(0),
    ) / D(len(paired))
    return {
        "paired_n": len(paired),
        "total_n": len(a),
        "mean_brier_improvement": str(improvement),
        "positive_improvement": improvement > 0,
        "statistical_significance_established": False,
        "baseline_coverage": score(baseline)["coverage"],
        "candidate_coverage": score(candidate)["coverage"],
    }


def block_bootstrap(
    values: list[Decimal], block_size: int, repetitions: int = 500, seed: int = 7
) -> dict[str, str]:
    import random

    data = [decimal(v) for v in values]
    if not data or not 1 <= block_size <= len(data) or not 100 <= repetitions <= 10000:
        raise DomainError("Invalid block bootstrap configuration")
    rng = random.Random(seed)
    means = []
    for _ in range(repetitions):
        sample: list[Decimal] = []
        while len(sample) < len(data):
            start = rng.randrange(len(data) - block_size + 1)
            sample.extend(data[start : start + block_size])
        means.append(sum(sample[: len(data)], D(0)) / D(len(data)))
    means.sort()
    return {
        "mean": str(sum(data, D(0)) / D(len(data))),
        "lower_95": str(means[int(D("0.025") * repetitions)]),
        "upper_95": str(means[min(repetitions - 1, int(D("0.975") * repetitions))]),
        "method": "moving-block percentile bootstrap; interval validity depends on sampling assumptions",
    }


def corrected_pvalue(pvalue: Decimal, trials: int) -> Decimal:
    p = decimal(pvalue)
    if not 0 <= p <= 1 or trials < 1:
        raise DomainError("Invalid p-value or trial count")
    return min(D(1), p * D(trials))


def validation_gate(
    candidate_brier: Decimal,
    baseline_brier: Decimal,
    sample_count: int,
    total_trials: int,
    supplied_valid_pvalue: Decimal,
    min_samples: int = 100,
) -> dict[str, Any]:
    candidate, baseline = decimal(candidate_brier), decimal(baseline_brier)
    if min(candidate, baseline) < 0 or sample_count < 0 or min_samples < 1:
        raise DomainError("Invalid evaluation")
    adjusted = corrected_pvalue(supplied_valid_pvalue, total_trials)
    reasons = []
    if sample_count < min_samples:
        reasons.append("insufficient_samples")
    if candidate >= baseline:
        reasons.append("no_predictive_lift")
    if adjusted > D("0.05"):
        reasons.append("multiple_testing_gate")
    return {
        "research_gate_passed": not reasons,
        "adjusted_pvalue": str(adjusted),
        "reasons": reasons,
        "deployment_authorized": False,
        "note": "Requires a valid externally calculated test p-value; no economic or trading-performance conclusion.",
    }


def model_health(
    reference: list[Forecast],
    recent: list[Forecast],
    minimum: int = 30,
    max_brier_degradation: Decimal = D("0.05"),
    min_coverage: Decimal = D("0.8"),
) -> dict[str, Any]:
    if minimum < 1 or decimal(max_brier_degradation) < 0 or not 0 <= decimal(min_coverage) <= 1:
        raise DomainError("Invalid health policy")
    old, new = score(reference), score(recent)
    reasons = []
    if old["n"] < minimum or new["n"] < minimum:
        reasons.append("insufficient_monitoring_samples")
    if decimal(new["coverage"]) < min_coverage:
        reasons.append("coverage_decline")
    if (
        old["brier"] is not None
        and new["brier"] is not None
        and decimal(new["brier"]) - decimal(old["brier"]) > max_brier_degradation
    ):
        reasons.append("forecast_deterioration")
    return {
        "state": "observation_only" if reasons else "eligible_for_review",
        "reasons": reasons,
        "reference": old,
        "recent": new,
        "automatically_promoted": False,
    }


def causal_splits(
    decisions: list[datetime],
    label_ends: list[datetime],
    train_min: int,
    test_size: int,
    embargo: timedelta,
) -> list[dict[str, list[int]]]:
    if (
        len(decisions) != len(label_ends)
        or train_min < 1
        or test_size < 1
        or embargo < timedelta(0)
    ):
        raise DomainError("Invalid chronological split inputs")
    stamps = [utc(t) for t in decisions]
    ends = [utc(t) for t in label_ends]
    if any(a >= b for a, b in zip(stamps, stamps[1:], strict=False)) or any(
        e < t for e, t in zip(ends, stamps, strict=True)
    ):
        raise DomainError("Chronology or target horizon invalid")
    return [
        {
            "train": [i for i in range(start) if ends[i] < stamps[start] - embargo],
            "test": list(range(start, min(start + test_size, len(stamps)))),
        }
        for start in range(train_min, len(stamps), test_size)
    ]


def prediction_band(
    point: Decimal, errors: list[Decimal], alpha: Decimal = D("0.1"), minimum: int = 30
) -> dict[str, Any]:
    """Split-conformal-style absolute-error quantile; time-series coverage is NOT guaranteed."""
    from decimal import ROUND_CEILING

    center = decimal(point)
    tail = decimal(alpha)
    residuals = sorted(abs(decimal(e)) for e in errors)
    if not 0 < tail < 1 or minimum < 1:
        raise DomainError("Invalid interval policy")
    rank = int((D(len(residuals) + 1) * (D(1) - tail)).to_integral_value(rounding=ROUND_CEILING))
    if len(residuals) < minimum or rank > len(residuals):
        return {
            "state": "abstain",
            "reason": "insufficient_calibration_data",
            "lower": None,
            "upper": None,
        }
    radius = residuals[rank - 1]
    return {
        "state": "estimated",
        "lower": str(center - radius),
        "upper": str(center + radius),
        "nominal_coverage": str(D(1) - tail),
        "calibration_n": len(residuals),
        "time_series_coverage_guaranteed": False,
        "assumption": "Independent held-out residuals and appropriate distribution assumptions required; shifted markets need separate evaluation",
    }
