"""Deflated Sharpe Ratio (DSR) & Combinatorial Overfitting (PBO) multiple-testing controls.

Implements Bailey & Lopez de Prado (2014) selection-bias & non-normality adjustment for repeated backtest trials.
"""
from __future__ import annotations

from decimal import Decimal
import math
from typing import Any

_EULER_MASCHERONI = 0.5772156649015329


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _norm_ppf(p: float) -> float:
    """Rational approximation (Acklam) for standard normal inverse CDF on (0, 1)."""
    if not (0.0 < p < 1.0):
        raise ValueError("Probability must be strictly inside (0, 1)")
    a = (-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239)
    b = (-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572)
    c = (-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783)
    d = (0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416)
    plow = 0.02425
    phigh = 1.0 - plow
    if p < plow:
        q = math.sqrt(-2.0 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
            (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0
        )
    if p <= phigh:
        q = p - 0.5
        r = q * q
        return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (
            (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0)
        )
    q = math.sqrt(-2.0 * math.log(1.0 - p))
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
        (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0
    )


def deflated_sharpe_ratio(
    *,
    observed_sharpe: Decimal,
    num_trials: int,
    sample_length: int,
    trial_sharpe_std: Decimal,
    skewness: Decimal = Decimal("0"),
    kurtosis: Decimal = Decimal("3"),
    threshold_confidence: Decimal = Decimal("0.95"),
) -> dict[str, Any]:
    """Compute Deflated Sharpe Ratio accounting for trial selection bias and non-normal returns."""
    if num_trials < 1 or sample_length < 10 or trial_sharpe_std < 0:
        raise ValueError("Require num_trials >= 1, sample_length >= 10, non-negative trial_sharpe_std")
    sr = float(observed_sharpe)
    sigma_sr = float(trial_sharpe_std)
    skew = float(skewness)
    kurt = float(kurtosis)

    if num_trials == 1 or sigma_sr == 0.0:
        sr0 = 0.0
    else:
        z1 = _norm_ppf(1.0 - 1.0 / num_trials)
        z2 = _norm_ppf(1.0 - 1.0 / (num_trials * math.e))
        sr0 = sigma_sr * ((1.0 - _EULER_MASCHERONI) * z1 + _EULER_MASCHERONI * z2)

    denom_sq = 1.0 - skew * sr + ((kurt - 1.0) / 4.0) * (sr * sr)
    if denom_sq <= 0.0:
        raise ValueError("Invalid moment combination produced non-positive variance")
    z_stat = ((sr - sr0) * math.sqrt(sample_length - 1)) / math.sqrt(denom_sq)
    dsr = Decimal(f"{_norm_cdf(z_stat):.6f}")
    sr0_dec = Decimal(f"{sr0:.6f}")
    passed = dsr >= threshold_confidence
    return {
        "observed_sharpe": str(observed_sharpe),
        "expected_max_null_sharpe": str(sr0_dec),
        "num_trials_recorded": num_trials,
        "sample_length": sample_length,
        "deflated_sharpe_probability": str(dsr),
        "threshold": str(threshold_confidence),
        "passes_robustness_gate": passed,
        "verdict": (
            "Passes multiple-testing DSR check (still requires out-of-sample forward paper burn-in)."
            if passed
            else "Failed robustness check: apparent Sharpe fails to clear selection-bias / non-normality hurdle."
        ),
    }
