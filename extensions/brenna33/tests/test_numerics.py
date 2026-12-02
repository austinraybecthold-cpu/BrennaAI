from datetime import UTC, datetime, timedelta
from decimal import Decimal as D

import pytest

from brenna33.common import DomainError, Forbidden, canonical, decimal
from brenna33.evidence import Rights, Snapshot, as_known, calculate, quality
from brenna33.forecasting import (
    Forecast,
    block_bootstrap,
    causal_splits,
    contribution,
    corrected_pvalue,
    model_health,
    score,
    validation_gate,
)
from brenna33.research_tools import (
    Frame,
    disclosure,
    event_study,
    feed_checks,
    question_proposals,
    retention_inventory,
)
from brenna33.scenarios import Scenario, capacity, exposure, reconcile, reverse_stress, simulate
from brenna33.workflows import (
    CandidateInformation,
    agent_comparison,
    alert_policy,
    blind_replay,
    material_changes,
    rank_information,
    resolve_numeric,
    search_failures,
)

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def snapshot(value="100", rights=None, **kw):
    return Snapshot(
        "s",
        "a",
        NOW,
        NOW,
        canonical({"price": value, "nested": {"x": "5"}}),
        rights or Rights("license", frozenset({"derived", "display", "export"})),
        **kw,
    )


@pytest.mark.parametrize("value", [1.1, True, "NaN", "Infinity", {}, None])
def test_decimal_rejects_unsafe(value):
    with pytest.raises(DomainError):
        decimal(value)


def test_canonical_exact():
    assert canonical({"x": D("0.1")}) == '{"x":"0.1"}'


def test_source_hash_stable():
    assert snapshot().content_hash == snapshot().content_hash


def test_nested_field_claim():
    x = calculate({"s": snapshot()}, [("s", "nested.x")], "select", "a", NOW, "5")
    assert x["verified_numeric_value"] and not x["semantic_narrative_verified"]


@pytest.mark.parametrize(
    "op,args,expected",
    [
        ("sum", ["price", "nested.x"], "105"),
        ("difference", ["price", "nested.x"], "95"),
        ("multiply", ["price", "nested.x"], "500"),
        ("divide", ["price", "nested.x"], "20"),
        ("percent_change", ["price", "nested.x"], "-95"),
    ],
)
def test_claim_arithmetic(op, args, expected):
    assert D(
        calculate({"s": snapshot()}, [("s", p) for p in args], op, "a", NOW, expected)["value"]
    ) == D(expected)


def test_claim_mismatch():
    with pytest.raises(DomainError):
        calculate({"s": snapshot()}, [("s", "price")], "select", "a", NOW, "999")


def test_claim_tenant_isolation():
    with pytest.raises(Forbidden):
        calculate({"s": snapshot()}, [("s", "price")], "select", "b", NOW)


def test_claim_license_expiry():
    s = snapshot(rights=Rights("license", frozenset({"derived"}), NOW))
    with pytest.raises(Forbidden):
        calculate({"s": s}, [("s", "price")], "select", "a", NOW)


def test_claim_reconstruction_rejected():
    with pytest.raises(DomainError):
        calculate({"s": snapshot(reconstructed=True)}, [("s", "price")], "select", "a", NOW)


def test_as_known_future():
    assert as_known([snapshot()], NOW - timedelta(seconds=1)) == []


def test_quality_flags():
    result = quality(16, 15, D("0.9"), D("0.5"), True)
    assert (
        not result["usable"]
        and result["forecast_confidence"] is None
        and "sequence_gap" in result["reasons"]
    )


def test_brier_and_log_loss():
    r = score([Forecast("a", D("0.8"), 1), Forecast("b", D("0.2"), 0)])
    assert D(r["brier"]) == D("0.04") and D(r["log_loss"]) > 0


def test_abstention_coverage():
    r = score([Forecast("a", None, 1), Forecast("b", D("0.5"), 0)])
    assert r["coverage"] == "0.5" and r["n"] == 1


def test_zero_probability_event():
    r = score([Forecast("a", D(0), 1)])
    assert r["log_loss"] is None and r["zero_probability_observed_events"] == 1


def test_empty_forecast_rejected():
    with pytest.raises(DomainError):
        score([])


def test_duplicate_forecast_rejected():
    with pytest.raises(DomainError):
        score([Forecast("a", D(0), 0)] * 2)


@pytest.mark.parametrize("p", ["-0.1", "1.1", "NaN"])
def test_probability_validation(p):
    with pytest.raises(DomainError):
        Forecast("a", D(p), 1)


def test_contribution_paired():
    result = contribution([Forecast("a", D("0.5"), 1)], [Forecast("a", D("0.9"), 1)])
    assert result["positive_improvement"] and not result["statistical_significance_established"]


def test_contribution_mismatched_cases():
    with pytest.raises(DomainError):
        contribution([Forecast("a", D(0), 1)], [Forecast("b", D(0), 1)])


def test_contribution_mismatched_outcome():
    with pytest.raises(DomainError):
        contribution([Forecast("a", D(0), 1)], [Forecast("a", D(0), 0)])


def test_bootstrap_repeatable():
    a = block_bootstrap([D(i) for i in range(10)], 3, 100)
    assert a == block_bootstrap([D(i) for i in range(10)], 3, 100)
    assert D(a["lower_95"]) <= D(a["upper_95"])


def test_multiple_testing_correction():
    assert corrected_pvalue(D("0.01"), 10) == D("0.10")


def test_statistical_gate_not_deployment():
    r = validation_gate(D("0.1"), D("0.2"), 200, 1, D("0.01"))
    assert r["research_gate_passed"] and not r["deployment_authorized"]


def test_drift_demotes():
    a = [Forecast(str(i), D("0.9"), 1) for i in range(30)]
    b = [Forecast(str(i), D("0.1"), 1) for i in range(30)]
    assert model_health(a, b)["state"] == "observation_only"


def test_health_insufficient_sample():
    assert (
        "insufficient_monitoring_samples"
        in model_health([Forecast("a", D(1), 1)], [Forecast("a", D(1), 1)])["reasons"]
    )


def test_causal_splits_remove_overlapping_labels():
    ts = [NOW + timedelta(hours=i) for i in range(10)]
    ends = [t + timedelta(hours=2) for t in ts]
    for split in causal_splits(ts, ends, 5, 2, timedelta(hours=1)):
        assert all(ends[i] < ts[split["test"][0]] - timedelta(hours=1) for i in split["train"])


def test_scenario_cost():
    assert D(simulate(D(1000), Scenario("test", D("0.01")))["hypothetical_net_change"]) == 9


def test_scenario_feed_blocks():
    assert simulate(D(1000), Scenario("test", D("0.1"), feed_failure=True))["entry_blocked"]


def test_reverse_stress_finds_grid_failure():
    r = reverse_stress(D(1000), D(100), [D("-0.05"), D("-0.2")], [D(0)], [D(0)])
    assert r["nearest_tested_failure"]["return"] == "-0.2" and r["event_probability"] is None


def test_capacity_partial_fill():
    r = capacity([(D(101), D(1)), (D(102), D(2))], D(4), "BUY", D(100))
    assert r["filled_qty"] == "3" and not r["fully_supported_by_snapshot"]


def test_capacity_sell_ordering():
    r = capacity([(D(99), D(1)), (D(98), D(1))], D(1), "SELL", D(100))
    assert r["average_price"] == "99"


def test_exposure_bounded():
    r = exposure(
        {"venue": D(100), "stable": D(100)}, [("venue", "stable", D("0.5"))], {"venue": D(1)}
    )
    assert r["modeled_impairment"]["stable"] == "50.0" and not r["sum_is_portfolio_loss"]


def test_reconciliation_missing_and_difference():
    a = [{"id": "a", "price": "100", "qty": "1", "fee": "1", "time_ms": 1}]
    b = [{"id": "a", "price": "101", "qty": "0.5", "fee": "2", "time_ms": 4}]
    assert reconcile(a, b)["comparisons"][0]["timing_difference_ms"] == 3
    assert reconcile(a, [])["comparisons"][0]["status"] == "missing_observed"


def test_information_ranking_respects_deadline():
    rows = [
        CandidateInformation("fast", D(1), D(1), 1),
        CandidateInformation("slow", D(9), D(1), 60),
    ]
    assert [r["name"] for r in rank_information(rows, 10, D(5))] == ["fast"]


def test_alert_policy_costs():
    assert alert_policy(D("0.6"), D(9), D(1))["notify"] is False
    assert alert_policy(D("0.6"), D(1), D(9))["notify"] is True


def test_material_change():
    assert material_changes({"x": D(1)}, {"x": D(3)}, {"x": D(2)})[0]["delta"] == "2"


def test_blind_replay_recursive_redaction():
    rows = [
        {
            "available_at": NOW.isoformat(),
            "data": {"future_price": "9", "price": "1"},
            "outcome": 1,
        },
        {"available_at": (NOW + timedelta(hours=1)).isoformat(), "price": "9"},
    ]
    result = blind_replay(rows, NOW)
    assert (
        len(result) == 1 and "outcome" not in result[0] and "future_price" not in result[0]["data"]
    )


def test_failure_matching():
    assert (
        search_failures([{"id": "a", "tags": ["gap", "stale"]}], {"gap"})[0]["similarity"] == "0.5"
    )


def test_agent_eval_requires_same_cases():
    rows = [
        {
            "case_id": "a",
            "workflow": "one",
            "correct": True,
            "unsupported_claims": 0,
            "latency_ms": 1,
            "cost_usd": "0.1",
        },
        {
            "case_id": "b",
            "workflow": "four",
            "correct": True,
            "unsupported_claims": 0,
            "latency_ms": 1,
            "cost_usd": "0.1",
        },
    ]
    with pytest.raises(DomainError):
        agent_comparison(rows)


def test_resolve_horizon():
    r = resolve_numeric(
        NOW, [{"id": "a", "observed_at": NOW.isoformat(), "value": "101"}], "gt", D(100)
    )
    assert r["outcome"] == 1


def test_event_study_rejects_late_information():
    with pytest.raises(DomainError):
        event_study(
            [
                {
                    "id": "a",
                    "available_at": (NOW + timedelta(seconds=1)).isoformat(),
                    "entry_at": NOW.isoformat(),
                    "exit_at": (NOW + timedelta(hours=1)).isoformat(),
                    "event_return": "0.1",
                    "control_return": "0",
                    "cost_difference": "0",
                }
            ]
        )


def test_feed_faults():
    r = feed_checks([Frame(1, NOW, NOW, "a"), Frame(3, NOW, NOW, "a")], NOW, 10)
    assert set(r["problems"]) == {"duplicate_message", "sequence_gap_or_reorder"}


def test_question_proposals_bounded():
    assert question_proposals({"missing_options": True}, "0.5") == []
    assert len(question_proposals({"missing_options": True}, "1")) == 1


def test_disclosure_gate():
    assert not disclosure(
        {"scope": "btc", "disclosed_conflict_ids": []}, [{"id": "s", "scope": "all"}]
    )["publication_permitted"]


def test_retention_no_erasure_claim():
    assert not retention_inventory([], True, ["processor"])["global_erasure_verified"]
