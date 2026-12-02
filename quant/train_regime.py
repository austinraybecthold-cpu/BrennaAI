"""Optional offline, chronological research. No deployed trading model is implied.

Run with `uv sync --group ml` then `uv run python -m quant.train_regime dataset.csv out`.
CSV columns: ts, available_at, ofi, vpin, skew, net_units, next_return.
Features must have been captured before the target period; provide a separate data audit.
"""

import argparse
import csv
import hashlib
import json
from datetime import datetime
from pathlib import Path
from typing import Any

FEATURES = ("ofi", "vpin", "skew", "net_units")


def train(
    path: Path, output: Path, initial_train: int = 500, test_size: int = 100
) -> dict[str, Any]:
    import numpy as np
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.metrics import balanced_accuracy_score

    from .engine.backtest import walk_forward

    raw = list(csv.DictReader(path.open()))
    if len(raw) < initial_train + test_size + 2:
        raise ValueError("Dataset too small for walk-forward evaluation and untouched holdout")
    times = [datetime.fromisoformat(r["ts"]) for r in raw]
    available = [datetime.fromisoformat(r["available_at"]) for r in raw]
    if any(t.tzinfo is None for t in times + available):
        raise ValueError("UTC-aware feature timestamps required")
    if any(a >= b for a, b in zip(times, times[1:], strict=False)):
        raise ValueError("Unique chronological samples required")
    if any(a > t for a, t in zip(available, times, strict=True)):
        raise ValueError("Feature unavailable at decision time")
    x = np.array([[float(r[k]) for k in FEATURES] for r in raw])
    y = np.array([int(float(r["next_return"]) > 0) for r in raw])
    if not np.isfinite(x).all():
        raise ValueError("Nonfinite feature")
    holdout_start = len(raw) - test_size
    folds = []
    for train_indices, test_indices in walk_forward(
        holdout_start, initial_train, test_size, embargo=1
    ):
        tr, te = list(train_indices), list(test_indices)
        model = HistGradientBoostingClassifier(
            max_iter=50, max_leaf_nodes=7, l2_regularization=1, random_state=42
        )
        model.fit(x[tr], y[tr])
        score = float(balanced_accuracy_score(y[te], model.predict(x[te])))
        folds.append(
            {
                "train_end": max(tr),
                "test_start": min(te),
                "test_end": max(te),
                "balanced_accuracy": score,
            }
        )
    model = HistGradientBoostingClassifier(
        max_iter=50, max_leaf_nodes=7, l2_regularization=1, random_state=42
    )
    model.fit(x[: holdout_start - 1], y[: holdout_start - 1])
    predicted = model.predict(x[holdout_start:])
    score = float(balanced_accuracy_score(y[holdout_start:], predicted))
    result = {
        "dataset_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "feature_order": FEATURES,
        "folds": folds,
        "holdout_rows": test_size,
        "holdout_balanced_accuracy": score,
        "baseline_balanced_accuracy": 0.5,
        "candidate_directional_lift": score - 0.5,
        "deployment_accepted": False,
        "reason": "Cost-adjusted strategy lift and paper burn-in remain mandatory; classifier accuracy is insufficient.",
        "predictions": [int(p) for p in predicted],
        "random_seed": 42,
    }
    output.mkdir(parents=True, exist_ok=True)
    (output / "evaluation.json").write_text(json.dumps(result, indent=2))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(json.dumps(train(args.dataset, args.output), indent=2))
