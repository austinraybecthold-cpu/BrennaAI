import pytest
from fastapi.testclient import TestClient

from brenna33.api import create_app
from brenna33.common import DomainError
from brenna33.service import Actor


@pytest.fixture
def client(tmp_path):
    app = create_app(
        tmp_path / "api.db",
        {
            "a" * 32: Actor("a", "alice", "owner"),
            "b" * 32: Actor("b", "bob", "owner"),
            "v" * 32: Actor("a", "viewer", "viewer"),
        },
    )
    with TestClient(app) as c:
        c.headers["Authorization"] = "Bearer " + "a" * 32
        yield c


def test_health(client):
    assert client.get("/health/live").status_code == 200


def test_no_anonymous_access(client):
    client.headers.clear()
    assert client.get("/api/v2/research33/features").status_code == 401


def test_all_33_mapped(client):
    rows = client.get("/api/v2/research33/features").json()
    assert {r["id"] for r in rows} == set(range(1, 34))


def test_api_create_and_cross_tenant_read(client):
    r = client.post(
        "/api/v2/research33/resources",
        json={
            "kind": "model",
            "payload": {
                "name": "test",
                "dataset_hash": "x",
                "evaluation": {},
                "status": "observation",
            },
        },
    )
    assert r.status_code == 201
    resource_id = r.json()["id"]
    client.headers["Authorization"] = "Bearer " + "b" * 32
    assert client.get("/api/v2/research33/resources/" + resource_id).status_code == 404


def test_api_scoring_decimal_strings(client):
    r = client.post(
        "/api/v2/research33/tools/score",
        json={"payload": {"forecasts": [{"case_id": "a", "probability": "0.8", "outcome": 1}]}},
    )
    assert r.status_code == 200 and r.json()["brier"] == "0.04"


def test_api_rejects_binary_floats(client):
    r = client.post(
        "/api/v2/research33/tools/score",
        json={"payload": {"forecasts": [{"case_id": "a", "probability": 0.8, "outcome": 1}]}},
    )
    assert r.status_code == 422


def test_viewer_tool_forbidden(client):
    client.headers["Authorization"] = "Bearer " + "v" * 32
    assert (
        client.post(
            "/api/v2/research33/tools/questions",
            json={"payload": {"coverage": {}, "remaining_budget": "0"}},
        ).status_code
        == 403
    )


def test_tokens_required(tmp_path):
    with pytest.raises(DomainError):
        create_app(tmp_path / "api.db", {})


def test_unknown_action(client):
    assert client.post("/api/v2/research33/tools/missing", json={"payload": {}}).status_code == 422
