import json
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal as D
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from brenna33.api import create_app
from brenna33.common import DomainError
from brenna33.evidence import Rights, Snapshot, calculate, quality
from brenna33.forecasting import Forecast, score, validation_gate
from brenna33.research_tools import event_study, feed_checks
from brenna33.scenarios import capacity, exposure, reverse_stress
from brenna33.service import Actor
from brenna33.workflows import agent_comparison, resolve_numeric

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def advance(monkeypatch, stamp):
    import brenna33.service as svc
    import brenna33.store as store

    monkeypatch.setattr(svc, "now", lambda: stamp)
    monkeypatch.setattr(store, "now", lambda: stamp)


def test_successful_horizon_resolution(research, owner, source, monkeypatch):
    target = datetime.now(UTC) + timedelta(hours=1)
    t = research.create(
        owner,
        "thesis",
        {
            "title": "synthetic test",
            "symbol": "BTC/USD",
            "hypothesis": "Test",
            "deadline": target.isoformat(),
            "invalidation": "missing data",
            "source_ids": [source["id"]],
            "resolution": {"field": "price", "operator": "gte", "threshold": "100"},
        },
    )
    research.action(owner, t["id"], "register", {}, 1)
    advance(monkeypatch, target + timedelta(seconds=1))
    outcome = research.create(
        owner,
        "source",
        source["payload"] | {"observed_at": target.isoformat(), "payload": {"price": "101"}},
    )
    research.action(owner, t["id"], "resolve", {"observation_ids": [outcome["id"]]}, 2)
    assert research.history(owner, t["id"])[-1]["data"]["outcome"]["outcome"] == 1


def test_league_scores_identical_fixed_cases_and_abstention(
    research, owner, analyst, source, monkeypatch
):
    target = datetime.now(UTC) + timedelta(hours=1)
    league = research.create(
        owner,
        "league",
        {
            "title": "synthetic league",
            "members": ["alice", "bob"],
            "deadline": target.isoformat(),
            "case_ids": ["x", "y"],
        },
    )
    research.action(owner, league["id"], "forecast", {"case_id": "x", "probability": "0.9"}, 1)
    research.action(analyst, league["id"], "forecast", {"case_id": "x", "probability": "0.5"}, 2)
    research.action(analyst, league["id"], "forecast", {"case_id": "y", "probability": "0.5"}, 3)
    advance(monkeypatch, target + timedelta(seconds=1))
    research.action(
        owner,
        league["id"],
        "resolve",
        {"outcomes": {"x": 1, "y": 0}, "evidence_ids": [source["id"]]},
        4,
    )
    results = research.league_results(owner, league["id"])
    assert results["alice"]["coverage"] == "0.5" and results["bob"]["coverage"] == "1"
    assert results["alice"]["n"] == 1 and results["bob"]["n"] == 2


def test_export_omits_nonexportable_source_and_thesis(research, owner, source):
    restricted = research.create(
        owner,
        "source",
        source["payload"] | {"permitted": ["display", "derived"], "payload": {"price": "12345"}},
    )
    t = research.create(
        owner,
        "thesis",
        {
            "title": "restricted-derived",
            "symbol": "BTC/USD",
            "hypothesis": "restricted",
            "deadline": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
            "invalidation": "x",
            "source_ids": [restricted["id"]],
            "resolution": {"field": "price", "operator": "gt", "threshold": "1"},
        },
    )
    export = research.export(owner)
    ids = {r["resource"]["id"] for r in export["resources"]}
    assert restricted["id"] not in ids and t["id"] not in ids


def test_claim_zero_division_and_bad_path():
    snapshot = Snapshot("s", "a", NOW, NOW, '{"x":"0"}', Rights("l", frozenset({"derived"})))
    for operands in [[("s", "x"), ("s", "x")], [("s", "missing"), ("s", "x")]]:
        with pytest.raises(DomainError):
            calculate({"s": snapshot}, operands, "divide", "a", NOW)


@pytest.mark.parametrize("coverage,agreement", [("-1", "1"), ("1", "2")])
def test_quality_invalid_ranges(coverage, agreement):
    with pytest.raises(DomainError):
        quality(0, 15, D(coverage), D(agreement))


@pytest.mark.parametrize("side", ["SHORT", "FUTURES"])
def test_capacity_scope(side):
    with pytest.raises(DomainError):
        capacity([(D(1), D(1))], D(1), side, D(1))


def test_exposure_bad_edge():
    with pytest.raises(DomainError):
        exposure({"a": D(1)}, [("a", "missing", D(1))], {"a": D(1)})


def test_reverse_stress_budget_bound():
    with pytest.raises(DomainError):
        reverse_stress(D(1), D(1), [D(0)] * 101, [D(0)] * 100, [D(0)])


def test_forward_score_all_abstain():
    assert score([Forecast("a", None, 1)])["brier"] is None


def test_research_gate_rejects_many_search_trials():
    assert not validation_gate(D("0.1"), D("0.2"), 1000, 100, D("0.01"))["research_gate_passed"]


def test_event_study_matched_net():
    r = event_study(
        [
            {
                "id": "a",
                "available_at": NOW.isoformat(),
                "entry_at": NOW.isoformat(),
                "exit_at": (NOW + timedelta(hours=1)).isoformat(),
                "event_return": "0.1",
                "control_return": "0.05",
                "cost_difference": "0.01",
            }
        ]
    )
    assert D(r["mean_net_excess_return"]) == D("0.04") and not r["causal_effect_established"]


def test_agent_eval_aggregates_cost():
    r = agent_comparison(
        [
            {
                "case_id": "a",
                "workflow": "one",
                "correct": True,
                "unsupported_claims": 0,
                "latency_ms": 100,
                "cost_usd": "0.01",
            }
        ]
    )
    assert (
        r["workflows"]["one"]["accuracy"] == "1"
        and r["workflows"]["one"]["total_cost_usd"] == "0.01"
    )


def test_resolution_no_coverage():
    assert resolve_numeric(NOW, [], "gt", D(1))["state"] == "unresolved"


def test_empty_feed_unusable():
    assert not feed_checks([], NOW, 15)["usable"]


def test_local_workbench_serves_without_embedding_tokens(tmp_path):
    secret = "k" * 40
    app = create_app(tmp_path / "web.db", {secret: Actor("a", "a", "owner")})
    with TestClient(app) as client:
        r = client.get("/desk")
        assert r.status_code == 200 and "Research Workbench" in r.text and secret not in r.text
        assert "localStorage" not in r.text


def test_identity_bridge_disables_local_bearer_requirement(tmp_path):
    app = create_app(
        tmp_path / "bridge.db", actor_dependency=lambda: Actor("trusted", "a", "owner")
    )
    with TestClient(app) as client:
        assert client.get("/api/v2/research33/features").status_code == 200


def test_local_cli_preserves_credentials(tmp_path):
    env = tmp_path / ".env.research33"
    command = [sys.executable, "-m", "brenna33.cli", "init", "--env", str(env)]
    import os

    settings = os.environ | {"PYTHONPATH": str(Path(__file__).parents[1] / "src")}
    first = subprocess.run(command, capture_output=True, text=True, env=settings)
    assert first.returncode == 0
    original = env.read_bytes()
    data = json.loads(env.read_text().splitlines()[0].split("=", 1)[1])
    token = next(iter(data))
    assert token not in first.stdout and len(token) >= 32
    second = subprocess.run(command, capture_output=True, text=True, env=settings)
    assert second.returncode != 0 and env.read_bytes() == original
