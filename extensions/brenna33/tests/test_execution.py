from datetime import UTC, datetime, timedelta
from decimal import Decimal as D

import pytest

from brenna33.common import Conflict, DomainError, Forbidden
from brenna33.forecasting import prediction_band


def test_prediction_band_abstains():
    assert prediction_band(D(100), [D(1)])["state"] == "abstain"


def test_prediction_band_no_coverage_guarantee():
    r = prediction_band(D(100), [D(1)] * 30)
    assert r["lower"] == "99" and r["upper"] == "101" and not r["time_series_coverage_guaranteed"]


def test_bounded_experiment_executes_pure_task(research, owner):
    e = research.create(
        owner,
        "experiment",
        {
            "hypothesis": "synthetic example",
            "budget": "1",
            "max_tasks": 1,
            "dataset_hash": "operator-declared",
        },
    )
    result = research.action(
        owner,
        e["id"],
        "run_task",
        {
            "task_id": "first",
            "cost": "0.1",
            "tool": "score",
            "inputs": {"forecasts": [{"case_id": "a", "probability": "0.8", "outcome": 1}]},
        },
        1,
    )
    assert result["version"] == 3
    final = research.history(owner, e["id"])[-1]["data"]
    assert final["observation"]["result"]["brier"] == "0.04" and not final["external_spend"]
    with pytest.raises(Conflict):
        research.action(
            owner,
            e["id"],
            "run_task",
            {"task_id": "second", "cost": "0.1", "tool": "score", "inputs": {}},
            3,
        )


def test_failed_calculation_still_records_reservation_and_failure(research, owner):
    e = research.create(
        owner,
        "experiment",
        {
            "hypothesis": "synthetic example",
            "budget": "1",
            "max_tasks": 1,
            "dataset_hash": "operator-declared",
        },
    )
    research.action(
        owner,
        e["id"],
        "run_task",
        {"task_id": "first", "cost": "0.1", "tool": "score", "inputs": {"forecasts": []}},
        1,
    )
    final = research.history(owner, e["id"])[-1]["data"]
    assert final["observation"]["status"] == "failed"
    assert len(research.history(owner, e["id"])) == 3


def test_arbitrary_code_cannot_be_a_task(research, owner):
    e = research.create(
        owner,
        "experiment",
        {"hypothesis": "synthetic example", "budget": "1", "max_tasks": 1, "dataset_hash": "x"},
    )
    with pytest.raises(DomainError):
        research.action(
            owner,
            e["id"],
            "run_task",
            {"tool": "python-eval", "inputs": {}, "cost": "0", "task_id": "bad"},
            1,
        )
    assert research.get(owner, e["id"])["version"] == 1


def test_publication_requires_recorded_conflict_disclosure(research, owner, source):
    t = research.create(
        owner,
        "thesis",
        {
            "title": "example",
            "symbol": "BTC/USD",
            "hypothesis": "example",
            "deadline": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
            "invalidation": "x",
            "source_ids": [source["id"]],
            "resolution": {"field": "price", "operator": "gt", "threshold": "1"},
        },
    )
    research.action(owner, t["id"], "register", {}, 1)
    c = research.create(
        owner,
        "conflict",
        {
            "relationship": "affiliate",
            "counterparty": "test entity",
            "scope": "all",
            "compensation": "operator-declared",
        },
    )
    with pytest.raises(Forbidden):
        research.action(owner, t["id"], "prepare_publication", {"disclosed_conflict_ids": []}, 2)
    research.action(owner, t["id"], "prepare_publication", {"disclosed_conflict_ids": [c["id"]]}, 2)
    package = research.history(owner, t["id"])[-1]["data"]["package"]
    assert not package["actually_published"] and len(package["disclosures"]) == 1
