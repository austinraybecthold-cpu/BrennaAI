from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import pytest

from brenna33.common import Conflict, DomainError, Forbidden, NotFound
from brenna33.service import Actor


def future():
    return (datetime.now(UTC) + timedelta(days=1)).isoformat()


def thesis(research, owner, source):
    return research.create(
        owner,
        "thesis",
        {
            "title": "Test thesis",
            "symbol": "BTC/USD",
            "hypothesis": "A testable synthetic case",
            "deadline": future(),
            "invalidation": "Evidence quality fails",
            "source_ids": [source["id"]],
            "resolution": {"field": "price", "operator": "gt", "threshold": "100"},
        },
    )


def test_tenant_isolation(research, owner, other, source):
    with pytest.raises(NotFound):
        research.get(other, source["id"])
    assert research.list_resources(other) == []


def test_verified_claim_service(research, owner, source):
    assert research.claim(owner, [(source["id"], "price")], "select", "100")["value"] == "100"


def test_thesis_freeze_and_revision_history(research, owner, source):
    item = thesis(research, owner, source)
    registered = research.action(owner, item["id"], "register", {}, 1)
    assert registered["state"] == "registered"
    revised = research.action(owner, item["id"], "revise", {"explanation": "New observation"}, 2)
    assert revised["payload"]["hypothesis"] == item["payload"]["hypothesis"]
    assert len(research.history(owner, item["id"])) == 3


def test_thesis_invalid_transition(research, owner, source):
    item = thesis(research, owner, source)
    with pytest.raises(Conflict):
        research.action(owner, item["id"], "revise", {"explanation": "x"}, 1)


def test_early_resolution_forbidden(research, owner, source):
    item = thesis(research, owner, source)
    research.action(owner, item["id"], "register", {}, 1)
    with pytest.raises(DomainError):
        research.action(owner, item["id"], "resolve", {"observation_ids": [source["id"]]}, 2)


def test_non_owner_revision_forbidden(research, owner, analyst, source):
    item = thesis(research, owner, source)
    research.action(owner, item["id"], "register", {}, 1)
    with pytest.raises(Conflict):
        research.action(analyst, item["id"], "revise", {"explanation": "x"}, 2)


def test_unsupported_symbol(research, owner, source):
    item = thesis(research, owner, source)
    p = item["payload"] | {"symbol": "SOL/USD"}
    with pytest.raises(DomainError):
        research.create(owner, "thesis", p)


def test_secret_rejected(research, owner):
    with pytest.raises(DomainError):
        research.create(
            owner,
            "failure",
            {
                "title": "a",
                "tags": [],
                "thesis_id": "x",
                "lesson": "a",
                "evidence_ids": [],
                "private_key": "secret",
            },
        )


def test_committee_blind_until_everyone_submits(research, owner, analyst, source):
    c = research.create(
        owner, "committee", {"subject_id": "x", "members": ["alice", "bob"], "deadline": future()}
    )
    research.action(
        owner, c["id"], "ballot", {"assessment": "yes", "evidence_ids": [source["id"]]}, 1
    )
    assert research.get(analyst, c["id"])["ballots"] == []
    assert not any(e["kind"] == "ballot" for e in research.history(analyst, c["id"]))
    with pytest.raises(Conflict):
        research.action(owner, c["id"], "close", {}, 2)
    research.action(
        analyst, c["id"], "ballot", {"assessment": "no", "evidence_ids": [source["id"]]}, 2
    )
    result = research.action(owner, c["id"], "close", {}, 3)
    assert len(result["ballots"]) == 2


def test_duplicate_ballot(research, owner, source):
    c = research.create(
        owner, "committee", {"subject_id": "x", "members": ["alice"], "deadline": future()}
    )
    research.action(
        owner, c["id"], "ballot", {"assessment": "yes", "evidence_ids": [source["id"]]}, 1
    )
    with pytest.raises(Conflict):
        research.action(
            owner, c["id"], "ballot", {"assessment": "no", "evidence_ids": [source["id"]]}, 2
        )


def test_committee_nonmember(research, owner, source):
    c = research.create(
        owner, "committee", {"subject_id": "x", "members": ["alice"], "deadline": future()}
    )
    outsider = Actor(owner.tenant, "charlie", "analyst")
    with pytest.raises(Forbidden):
        research.get(outsider, c["id"])


def test_experiment_atomic_budget(research, owner):
    e = research.create(
        owner,
        "experiment",
        {"hypothesis": "test", "budget": "1", "max_tasks": 5, "dataset_hash": "fixed"},
    )

    def reserve(i):
        try:
            research.action(owner, e["id"], "reserve", {"task_id": str(i), "cost": "0.75"}, 1)
            return True
        except Conflict:
            return False

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(reserve, range(4)))
    assert sum(results) == 1
    with pytest.raises(Conflict):
        research.action(owner, e["id"], "reserve", {"task_id": "next", "cost": "0.75"}, 2)


def test_result_must_be_reserved(research, owner):
    e = research.create(
        owner,
        "experiment",
        {"hypothesis": "test", "budget": "1", "max_tasks": 1, "dataset_hash": "fixed"},
    )
    with pytest.raises(Conflict):
        research.action(owner, e["id"], "result", {"task_id": "unknown", "result": "a"}, 1)


def test_independent_review_not_fabricated(research, owner):
    r = research.create(
        owner, "review", {"subject_id": "x", "scope": "method", "reviewer_id": "external"}
    )
    with pytest.raises(Forbidden):
        research.action(owner, r["id"], "attest", {"findings": "good", "evidence_ids": ["a"]}, 1)
    reviewer = Actor(owner.tenant, "external", "reviewer")
    research.action(
        reviewer,
        r["id"],
        "attest",
        {"findings": "Needs more evidence", "evidence_ids": ["review-document"]},
        1,
    )
    assert research.history(owner, r["id"])[-1]["data"]["independence_verified"] is False


def test_partner_requires_consent(research, owner):
    with pytest.raises(DomainError):
        research.create(
            owner,
            "partner",
            {"label": "Test Partner", "consent": False, "research_job": "briefing"},
        )


def test_partner_withdrawal_blocks_new_observations(research, owner):
    p = research.create(
        owner, "partner", {"label": "Test Partner", "consent": True, "research_job": "briefing"}
    )
    research.action(owner, p["id"], "withdraw_consent", {}, 1)
    with pytest.raises(Forbidden):
        research.action(
            owner, p["id"], "observation", {"metric": "used", "evidence": "interview"}, 2
        )


def test_incident_correction_preserved_and_delivery_pending(research, owner):
    i = research.create(
        owner,
        "incident",
        {
            "title": "Wrong source",
            "severity": "high",
            "affected_ids": ["report"],
            "description": "Needs correction",
        },
    )
    research.action(owner, i["id"], "acknowledge", {}, 1)
    research.action(owner, i["id"], "correct", {"correction": "Fixed", "evidence_ids": ["doc"]}, 2)
    result = research.action(owner, i["id"], "close", {}, 3)
    assert (
        result["state"] == "closed"
        and research.history(owner, i["id"])[-1]["data"]["notification_status"]
        == "pending_delivery"
    )


def test_incident_cannot_skip_correction(research, owner):
    i = research.create(
        owner,
        "incident",
        {"title": "Wrong source", "severity": "high", "affected_ids": [], "description": "a"},
    )
    with pytest.raises(Conflict):
        research.action(owner, i["id"], "close", {}, 1)


def test_export_redacts_unrevealed_peer_ballots(research, owner, analyst, source):
    c = research.create(
        owner, "committee", {"subject_id": "x", "members": ["alice", "bob"], "deadline": future()}
    )
    research.action(
        analyst,
        c["id"],
        "ballot",
        {"assessment": "SECRET_OPINION", "evidence_ids": [source["id"]]},
        1,
    )
    assert "SECRET_OPINION" not in str(research.export(owner))


def test_viewer_cannot_create(research, owner):
    viewer = Actor(owner.tenant, "view", "viewer")
    with pytest.raises(Forbidden):
        research.create(
            viewer,
            "model",
            {"name": "a", "dataset_hash": "x", "evaluation": {}, "status": "observation"},
        )


def test_blind_session_answer_locked_and_future_hidden(research, owner):
    now = datetime.now(UTC)
    b = research.create(
        owner,
        "blind_session",
        {
            "title": "exercise",
            "cutoff": now.isoformat(),
            "rows": [{"available_at": (now + timedelta(hours=1)).isoformat(), "price": "999"}],
        },
    )
    assert b["visible_rows"] == []
    research.action(owner, b["id"], "answer", {"probability": "0.6"}, 1)
    with pytest.raises(Conflict):
        research.action(owner, b["id"], "answer", {"probability": "0.9"}, 2)


def test_league_membership_and_early_resolution(research, owner, analyst, source):
    league = research.create(
        owner,
        "league",
        {"title": "test", "members": ["alice"], "deadline": future(), "case_ids": ["a"]},
    )
    with pytest.raises(Forbidden):
        research.action(
            analyst, league["id"], "forecast", {"case_id": "a", "probability": "0.5"}, 1
        )
    with pytest.raises(Conflict):
        research.action(
            owner,
            league["id"],
            "resolve",
            {"outcomes": {"a": 1}, "evidence_ids": [source["id"]]},
            1,
        )


def test_reconstructed_registration_rejected(research, owner, source):
    s = research.create(owner, "source", source["payload"] | {"reconstructed": True})
    t = thesis(research, owner, s)
    with pytest.raises(DomainError):
        research.action(owner, t["id"], "register", {}, 1)
