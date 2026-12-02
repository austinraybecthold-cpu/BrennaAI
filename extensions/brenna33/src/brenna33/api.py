"""Optional versioned API. No outbound network calls or public deployment logic."""

import hmac
import json
import os
from collections.abc import Callable
from importlib.resources import files
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, ConfigDict, Field

from .catalog import IDEAS
from .common import Conflict, DomainError, Forbidden, NotFound, canonical, decimal
from .forecasting import Forecast, contribution, model_health, prediction_band, score
from .ports import EventStore
from .research_tools import disclosure, event_study, question_proposals, retention_inventory
from .scenarios import Scenario, capacity, exposure, reconcile, reverse_stress, simulate
from .service import Actor, Research
from .store import Store
from .workflows import (
    CandidateInformation,
    agent_comparison,
    alert_policy,
    material_changes,
    rank_information,
)


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Create(Form):
    kind: str
    payload: dict[str, Any]


class Action(Form):
    action: str
    payload: dict[str, Any] = Field(default_factory=dict)
    expected_version: int = Field(ge=1)


class Claim(Form):
    operands: list[tuple[str, str]]
    operation: str
    expected: str | None = None


class Tool(Form):
    payload: dict[str, Any]


class Credentials:
    def __init__(self, tokens: dict[str, Actor]):
        if not tokens or any(len(k) < 32 for k in tokens):
            raise DomainError("Explicit unique local API tokens of at least 32 characters required")
        if any(a.role not in ("owner", "analyst", "reviewer", "viewer") for a in tokens.values()):
            raise DomainError("Unsupported role")
        self.tokens = tokens

    def resolve(self, authorization: str) -> Actor:
        if not authorization.startswith("Bearer ") or not authorization.isascii():
            raise Forbidden("Bearer credential required")
        supplied = authorization[7:]
        for token, actor in self.tokens.items():
            if hmac.compare_digest(supplied, token):
                return actor
        raise Forbidden("Invalid local API credential")


def create_app(
    store_path: str | Path | None = None,
    tokens: dict[str, Actor] | None = None,
    store: EventStore | None = None,
    actor_dependency: Callable[..., Any] | None = None,
) -> FastAPI:
    credentials: Credentials | None = None
    if actor_dependency is None:
        if tokens is None:
            raw = json.loads(os.environ.get("BRENNA33_TOKENS_JSON", "{}"))
            tokens = {token: Actor(**actor) for token, actor in raw.items()}
        credentials = Credentials(tokens)
    research = Research(
        store or Store(store_path or os.environ.get("BRENNA33_STORE", "./data/research33.sqlite3"))
    )
    app = FastAPI(title="BrennaAI Research Expansion", version="0.2.0")

    def local_auth(authorization: Annotated[str, Header()] = "") -> Actor:
        try:
            if credentials is None:
                raise Forbidden("Local credentials disabled")
            return credentials.resolve(authorization)
        except Forbidden as exc:
            raise HTTPException(401, "Authentication required") from exc

    authenticated = actor_dependency or local_auth

    def invoke(action: Any) -> Any:
        try:
            return action()
        except NotFound as exc:
            raise HTTPException(404, str(exc)) from exc
        except Forbidden as exc:
            raise HTTPException(403, str(exc)) from exc
        except Conflict as exc:
            raise HTTPException(409, str(exc)) from exc
        except (ValueError, KeyError, TypeError) as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.middleware("http")
    async def limits(request: Any, call_next: Any) -> Any:
        # Local baseline guard; production needs authenticated proxy/rate limiting.
        if int(request.headers.get("content-length", "0")) > 300000:
            return Response("Payload too large", status_code=413)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.get("/desk", response_class=HTMLResponse)
    def desk() -> str:
        return files("brenna33").joinpath("web/desk.html").read_text()

    @app.get("/health/live")
    def health() -> dict[str, str]:
        return {"status": "alive", "scope": "local_research_only"}

    @app.get("/api/v2/research33/features")
    def features(user: Actor = Depends(authenticated)) -> list[dict[str, Any]]:
        return [
            {"id": i, "name": name, "implemented_support": implementation, "remaining_gate": gate}
            for i, name, implementation, gate in IDEAS
        ]

    @app.post("/api/v2/research33/resources", status_code=201)
    def create(form: Create, user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.create(user, form.kind, form.payload))

    @app.get("/api/v2/research33/resources")
    def resources(user: Actor = Depends(authenticated), kind: str | None = None) -> Any:
        return invoke(lambda: research.list_resources(user, kind))

    @app.get("/api/v2/research33/resources/{resource_id}")
    def get(resource_id: str, user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.get(user, resource_id))

    @app.post("/api/v2/research33/resources/{resource_id}/actions")
    def act(resource_id: str, form: Action, user: Actor = Depends(authenticated)) -> Any:
        return invoke(
            lambda: research.action(
                user, resource_id, form.action, form.payload, form.expected_version
            )
        )

    @app.get("/api/v2/research33/resources/{resource_id}/history")
    def history(resource_id: str, user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.history(user, resource_id))

    @app.get("/api/v2/research33/leagues/{resource_id}/results")
    def results(resource_id: str, user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.league_results(user, resource_id))

    @app.post("/api/v2/research33/verify-claim")
    def claim(form: Claim, user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.claim(user, form.operands, form.operation, form.expected))

    @app.get("/api/v2/research33/export")
    def export(user: Actor = Depends(authenticated)) -> Any:
        return invoke(lambda: research.export(user))

    @app.get("/api/v2/research33/failures")
    def failures(user: Actor = Depends(authenticated), tags: str = "") -> Any:
        return invoke(lambda: research.failure_search(user, set(filter(None, tags.split(",")))))

    @app.get("/api/v2/research33/integrity")
    def integrity(user: Actor = Depends(authenticated)) -> dict[str, Any]:
        return {
            "tenant_chain_valid": research.store.verify(user.tenant),
            "independent_timestamp_verified": False,
        }

    @app.post("/api/v2/research33/tools/{name}")
    def tool(name: str, form: Tool, user: Actor = Depends(authenticated)) -> Any:
        def execute() -> Any:
            user.require("owner", "analyst", "reviewer")
            p = form.payload
            canonical(p)  # Reject binary floats/nonfinite/unsupported values before computation.

            def forecast(rows: list[dict[str, Any]]) -> list[Forecast]:
                return [
                    Forecast(
                        str(row["case_id"]),
                        decimal(row["probability"]) if row["probability"] is not None else None,
                        row["outcome"],
                    )
                    for row in rows
                ]

            if name == "prediction-band":
                return prediction_band(
                    decimal(p["point"]),
                    [decimal(x) for x in p["errors"]],
                    decimal(p.get("alpha", "0.1")),
                    int(p.get("minimum", 30)),
                )
            if name == "score":
                return score(forecast(p["forecasts"]))
            if name == "contribution":
                return contribution(forecast(p["baseline"]), forecast(p["candidate"]))
            if name == "model-health":
                return model_health(
                    forecast(p["reference"]), forecast(p["recent"]), int(p.get("minimum", 30))
                )
            if name == "scenario":
                return simulate(
                    decimal(p["notional"]),
                    Scenario(
                        **{
                            **p["scenario"],
                            "price_return": decimal(p["scenario"]["price_return"]),
                            "spread_bps": decimal(p["scenario"].get("spread_bps", "0")),
                            "slippage_bps": decimal(p["scenario"].get("slippage_bps", "0")),
                        }
                    ),
                )
            if name == "reverse-stress":
                return reverse_stress(
                    decimal(p["notional"]),
                    decimal(p["loss_threshold"]),
                    [decimal(x) for x in p["returns"]],
                    [decimal(x) for x in p["spreads"]],
                    [decimal(x) for x in p["slippages"]],
                )
            if name == "capacity":
                return capacity(
                    [(decimal(x[0]), decimal(x[1])) for x in p["levels"]],
                    decimal(p["qty"]),
                    p["side"],
                    decimal(p["reference_price"]),
                )
            if name == "exposure":
                return exposure(
                    {k: decimal(v) for k, v in p["nodes"].items()},
                    [(a, b, decimal(c)) for a, b, c in p["edges"]],
                    {k: decimal(v) for k, v in p["shocks"].items()},
                )
            if name == "reconcile":
                return reconcile(p["expected"], p["observed"])
            if name == "event-study":
                return event_study(p["events"])
            if name == "agent-comparison":
                return agent_comparison(p["records"])
            if name == "alert-policy":
                return alert_policy(
                    decimal(p["probability"]),
                    decimal(p["false_alarm_cost"]),
                    decimal(p["miss_cost"]),
                )
            if name == "material-changes":
                return material_changes(
                    {k: decimal(v) for k, v in p["previous"].items()},
                    {k: decimal(v) for k, v in p["current"].items()},
                    {k: decimal(v) for k, v in p["thresholds"].items()},
                )
            if name == "information":
                return rank_information(
                    [
                        CandidateInformation(
                            x["name"],
                            decimal(x["expected_entropy_reduction"]),
                            decimal(x["acquisition_cost"]),
                            x["delivery_seconds"],
                            x.get("usable", True),
                        )
                        for x in p["candidates"]
                    ],
                    p["deadline_seconds"],
                    decimal(p["budget"]),
                )
            if name == "questions":
                return question_proposals(p["coverage"], p["remaining_budget"])
            if name == "disclosure":
                return disclosure(p["publication"], p["conflicts"])
            if name == "retention-inventory":
                return retention_inventory(
                    research.list_resources(user), p["backups_present"], p["third_party_processors"]
                )
            raise DomainError("Unknown research tool")

        return invoke(execute)

    return app
