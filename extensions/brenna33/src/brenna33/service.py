from dataclasses import dataclass
from typing import Any
from uuid import uuid4

from .catalog import RESOURCE_REQUIREMENTS
from .common import Conflict, D, DomainError, Forbidden, NotFound, canonical, decimal, now, utc
from .evidence import Rights, Snapshot, authorize, calculate
from .forecasting import Forecast, score
from .ports import EventStore
from .workflows import blind_replay, resolve_numeric, search_failures


@dataclass(frozen=True)
class Actor:
    tenant: str
    user_id: str
    role: str

    def require(self, *roles: str) -> None:
        if self.role not in roles:
            raise Forbidden("Role does not permit this operation")


class Research:
    def __init__(self, store: EventStore):
        self.store = store

    def _events(self, actor: Actor, resource_id: str) -> list[dict[str, Any]]:
        events = self.store.read(actor.tenant, resource_id)
        if not events:
            raise NotFound("Resource unavailable in this tenant")
        return events

    def _state(self, actor: Actor, resource_id: str) -> dict[str, Any]:
        events = self._events(actor, resource_id)
        first = events[0]
        data = first["data"]
        state = {
            "id": resource_id,
            "kind": data["resource_kind"],
            "payload": data["payload"],
            "version": len(events),
            "owner": first["actor"],
            "state": "draft",
            "recorded_at": first["recorded_at"],
            "history": events,
        }
        for event in events[1:]:
            item = event["data"]
            if "state" in item:
                state["state"] = item["state"]
            if "payload_patch" in item:
                state["payload"] = {**state["payload"], **item["payload_patch"]}
        return state

    def _append(
        self, actor: Actor, state: dict[str, Any], kind: str, data: dict[str, Any], expected: int
    ) -> dict[str, Any]:
        if expected != state["version"]:
            raise Conflict("Version changed")
        self.store.append(actor.tenant, state["id"], actor.user_id, kind, data, expected)
        return self.get(actor, state["id"])

    def source(self, actor: Actor, resource_id: str) -> Snapshot:
        state = self._state(actor, resource_id)
        if state["kind"] != "source":
            raise DomainError("Evidence source required")
        p = state["payload"]
        return Snapshot(
            resource_id,
            actor.tenant,
            utc(p["observed_at"]),
            utc(state["recorded_at"]),
            canonical(p["payload"]),
            Rights(
                p["license_id"],
                frozenset(p["permitted"]),
                utc(p["expires_at"]) if p.get("expires_at") else None,
            ),
            p["reconstructed"],
        )

    def _validate(self, kind: str, p: dict[str, Any]) -> None:
        if kind not in RESOURCE_REQUIREMENTS or not RESOURCE_REQUIREMENTS[kind] <= p.keys():
            raise DomainError("Unknown resource or missing required fields")
        if len(canonical(p).encode()) > 250000:
            raise DomainError("Resource exceeds local payload budget")
        if kind == "thesis":
            if p["symbol"] not in ("BTC/USD", "ETH/USD"):
                raise DomainError("Only spot BTC/USD and ETH/USD")
            utc(p["deadline"])
            if not isinstance(p["source_ids"], list) or not p["source_ids"]:
                raise DomainError("Evidence IDs required")
            if p["resolution"].get("operator") not in ("gt", "gte", "lt", "lte"):
                raise DomainError("Explicit numeric resolution required")
            decimal(p["resolution"]["threshold"])
            if not p["resolution"].get("field"):
                raise DomainError("Resolution source field required")
        if kind == "source":
            if utc(p["observed_at"]) > now():
                raise DomainError("Future observations forbidden")
            if not isinstance(p["payload"], dict) or not isinstance(p["reconstructed"], bool):
                raise DomainError("Invalid evidence")
            if not isinstance(p["permitted"], list) or not set(p["permitted"]) <= {
                "display",
                "export",
                "share",
                "ai",
                "derived",
            }:
                raise DomainError("Invalid rights")
        if kind in ("committee", "league"):
            utc(p["deadline"])
            if (
                not isinstance(p["members"], list)
                or not p["members"]
                or len(set(p["members"])) != len(p["members"])
            ):
                raise DomainError("Unique members required")
        if kind == "league" and (
            not p["case_ids"] or len(set(p["case_ids"])) != len(p["case_ids"])
        ):
            raise DomainError("Unique cases required")
        if kind == "experiment" and (
            decimal(p["budget"]) < 0
            or not isinstance(p["max_tasks"], int)
            or not 1 <= p["max_tasks"] <= 100
        ):
            raise DomainError("Invalid bounded experiment")
        if kind == "partner" and p["consent"] is not True:
            raise DomainError("Partner observations require explicit consent")
        if kind == "incident" and p["severity"] not in ("low", "medium", "high", "critical"):
            raise DomainError("Invalid incident severity")
        if kind == "blind_session":
            utc(p["cutoff"])

        def reject_secrets(value: Any) -> None:
            if isinstance(value, dict):
                if any(
                    k.lower()
                    in {"password", "api_key", "secret_key", "private_key", "access_token"}
                    for k in value
                ):
                    raise DomainError("Secrets must not enter research payloads")
                for v in value.values():
                    reject_secrets(v)
            elif isinstance(value, list):
                for v in value:
                    reject_secrets(v)

        reject_secrets(p)

    def create(self, actor: Actor, kind: str, payload: dict[str, Any]) -> dict[str, Any]:
        actor.require("owner", "analyst", "reviewer")
        self._validate(kind, payload)
        if kind in ("conflict", "committee", "league"):
            actor.require("owner")
        identity = kind + "-" + uuid4().hex
        self.store.append(
            actor.tenant,
            identity,
            actor.user_id,
            "created",
            {"resource_kind": kind, "payload": payload},
            0,
        )
        return self.get(actor, identity)

    def get(self, actor: Actor, resource_id: str) -> dict[str, Any]:
        state = self._state(actor, resource_id)
        p = state["payload"]
        if (
            state["kind"] in ("committee", "league")
            and actor.user_id not in p["members"]
            and actor.role != "owner"
        ):
            raise Forbidden("Membership required")
        result = {k: v for k, v in state.items() if k != "history"}
        if state["kind"] == "source":
            authorize([self.source(actor, resource_id)], actor.tenant, "display", now())
        if state["kind"] == "blind_session":
            if actor.user_id != state["owner"] and actor.role != "owner":
                raise Forbidden("Private exercise")
            result["payload"] = {k: v for k, v in p.items() if k != "rows"}
            result["visible_rows"] = blind_replay(p["rows"], utc(p["cutoff"]))
        if state["kind"] == "committee":
            votes = [e for e in state["history"] if e["kind"] == "ballot"]
            result["submitted_members"] = [e["actor"] for e in votes]
            result["ballots"] = (
                [{"member": e["actor"], "ballot": e["data"]["ballot"]} for e in votes]
                if state["state"] == "closed"
                else []
            )
        return result

    def list_resources(self, actor: Actor, kind: str | None = None) -> list[dict[str, Any]]:
        ids = [
            e["stream"]
            for e in self.store.read(actor.tenant)
            if e["kind"] == "created" and (kind is None or e["data"]["resource_kind"] == kind)
        ]
        output = []
        for identity in ids:
            try:
                output.append(self.get(actor, identity))
            except Forbidden:
                continue
        return output

    def claim(
        self,
        actor: Actor,
        source_operands: list[tuple[str, str]],
        operation: str,
        expected: str | None = None,
    ) -> dict[str, Any]:
        return calculate(
            {i: self.source(actor, i) for i, _ in source_operands},
            source_operands,
            operation,
            actor.tenant,
            now(),
            expected,
        )

    def action(
        self, actor: Actor, resource_id: str, action: str, payload: dict[str, Any], expected: int
    ) -> dict[str, Any]:
        actor.require("owner", "analyst", "reviewer")
        state = self._state(actor, resource_id)
        kind = state["kind"]
        p = state["payload"]
        owner = actor.user_id == state["owner"] or actor.role == "owner"
        if action == "register" and kind == "thesis":
            if not owner or state["state"] != "draft":
                raise Conflict("Only the author may register a draft")
            if utc(p["deadline"]) <= now():
                raise DomainError("Deadline must be in the future at registration")
            sources = [self.source(actor, i) for i in p["source_ids"]]
            authorize(sources, actor.tenant, "derived", now())
            if any(s.reconstructed for s in sources):
                raise DomainError("Forward thesis requires contemporaneous evidence")
            return self._append(
                actor,
                state,
                "registered",
                {
                    "state": "registered",
                    "frozen_payload": p,
                    "source_hashes": {s.record_id: s.content_hash for s in sources},
                },
                expected,
            )
        if action == "revise" and kind == "thesis":
            if not owner or state["state"] not in ("registered", "revised"):
                raise Conflict("Only an active author may add a revision")
            if utc(p["deadline"]) <= now():
                raise Conflict("Post-deadline thesis revision forbidden")
            if not payload.get("explanation"):
                raise DomainError("Revision explanation required")
            return self._append(
                actor, state, "revised", {"state": "revised", "revision": payload}, expected
            )
        if action == "resolve" and kind == "thesis":
            actor.require("owner", "reviewer")
            if state["state"] not in ("registered", "revised"):
                raise Conflict("Only active theses can resolve")
            if now() < utc(p["deadline"]):
                raise DomainError("Cannot resolve before the forecast horizon")
            observed = []
            from .evidence import field

            for identity in payload.get("observation_ids", []):
                source = self.source(actor, identity)
                authorize([source], actor.tenant, "derived", now())
                observed.append(
                    {
                        "id": identity,
                        "observed_at": source.observed_at.isoformat(),
                        "value": field(source.payload, p["resolution"]["field"]),
                    }
                )
            result = resolve_numeric(
                utc(p["deadline"]),
                observed,
                p["resolution"]["operator"],
                decimal(p["resolution"]["threshold"]),
            )
            if result["state"] != "resolved":
                raise DomainError("No qualifying horizon observation")
            return self._append(
                actor, state, "resolved", {"state": "resolved", "outcome": result}, expected
            )
        if action == "prepare_publication" and kind == "thesis":
            if not owner or state["state"] not in (
                "registered",
                "revised",
                "resolved",
                "withdrawn",
            ):
                raise Conflict("Registered author-controlled thesis required")
            sources = [self.source(actor, identity) for identity in p["source_ids"]]
            authorize(sources, actor.tenant, "share", now())
            conflicts = [
                r
                for r in self.list_resources(actor, "conflict")
                if r["payload"]["scope"] in ("all", p["symbol"])
            ]
            supplied = set(payload.get("disclosed_conflict_ids", []))
            required = {r["id"] for r in conflicts}
            if not required <= supplied:
                raise Forbidden("Applicable commercial conflicts must be disclosed")
            package = {
                "thesis_id": resource_id,
                "original": p,
                "disclosures": [{"id": r["id"], **r["payload"]} for r in conflicts],
                "source_hashes": {r.record_id: r.content_hash for r in sources},
                "publication_status": "prepared_for_manual_review",
                "actually_published": False,
            }
            return self._append(
                actor, state, "publication_prepared", {"package": package}, expected
            )
        if action == "withdraw" and kind == "thesis":
            if not owner or state["state"] not in ("registered", "revised"):
                raise Conflict("Only an active author may withdraw")
            return self._append(
                actor,
                state,
                "withdrawn",
                {"state": "withdrawn", "reason": str(payload.get("reason", ""))},
                expected,
            )
        if kind == "committee":
            if action == "ballot":
                if actor.user_id not in p["members"]:
                    raise Forbidden("Committee membership required")
                if state["state"] == "closed" or now() >= utc(p["deadline"]):
                    raise Conflict("Ballot window closed")
                if any(
                    e["kind"] == "ballot" and e["actor"] == actor.user_id for e in state["history"]
                ):
                    raise Conflict("Ballot already sealed")
                if not payload.get("assessment") or not payload.get("evidence_ids"):
                    raise DomainError("Assessment and evidence required")
                for identity in payload["evidence_ids"]:
                    authorize([self.source(actor, identity)], actor.tenant, "derived", now())
                return self._append(actor, state, "ballot", {"ballot": payload}, expected)
            if action == "close":
                actor.require("owner")
                submitted = {e["actor"] for e in state["history"] if e["kind"] == "ballot"}
                if state["state"] == "closed" or (
                    now() < utc(p["deadline"]) and submitted != set(p["members"])
                ):
                    raise Conflict("Cannot reveal before all submissions or deadline")
                return self._append(actor, state, "closed", {"state": "closed"}, expected)
        if kind == "league":
            if action == "forecast":
                if actor.user_id not in p["members"]:
                    raise Forbidden("League membership required")
                if state["state"] == "resolved" or now() >= utc(p["deadline"]):
                    raise Conflict("Forecast window closed")
                if (
                    payload.get("case_id") not in p["case_ids"]
                    or not 0 <= decimal(payload.get("probability")) <= 1
                ):
                    raise DomainError("Invalid case/probability")
                return self._append(actor, state, "forecast", {"forecast": payload}, expected)
            if action == "resolve":
                actor.require("owner", "reviewer")
                if now() < utc(p["deadline"]) or state["state"] == "resolved":
                    raise Conflict("Resolution not available")
                outcomes = payload.get("outcomes", {})
                if set(outcomes) != set(p["case_ids"]) or any(
                    v not in (0, 1) or isinstance(v, bool) for v in outcomes.values()
                ):
                    raise DomainError("Every fixed case needs a binary outcome")
                if not payload.get("evidence_ids"):
                    raise DomainError("Resolution evidence required")
                for identity in payload["evidence_ids"]:
                    authorize([self.source(actor, identity)], actor.tenant, "derived", now())
                return self._append(
                    actor,
                    state,
                    "resolved",
                    {
                        "state": "resolved",
                        "outcomes": outcomes,
                        "evidence_ids": payload["evidence_ids"],
                    },
                    expected,
                )
        if kind == "blind_session" and action == "answer":
            if actor.user_id != state["owner"] or state["state"] == "answered":
                raise Conflict("Answer already locked or different author")
            probability = decimal(payload["probability"])
            if not 0 <= probability <= 1:
                raise DomainError("Invalid probability")
            return self._append(
                actor, state, "answered", {"state": "answered", "answer": payload}, expected
            )
        if kind == "experiment":
            if not owner:
                raise Forbidden("Experiment owner required")
            reservations = [e["data"] for e in state["history"] if e["kind"] == "reserved"]
            if action == "run_task":
                # Only bounded pure calculations are allowed. No eval, subprocess, model call or network.
                from .common import digest
                from .forecasting import Forecast, score
                from .scenarios import capacity, reverse_stress

                if payload.get("tool") not in ("reverse-stress", "capacity", "score"):
                    raise DomainError("Only allowlisted offline research tasks may execute")
                inputs = payload["inputs"]
                if len(canonical(inputs)) > 100000:
                    raise DomainError("Research input budget exceeded")
                reserved = self.action(
                    actor,
                    resource_id,
                    "reserve",
                    {"task_id": payload["task_id"], "cost": payload["cost"]},
                    expected,
                )
                task_result: dict[str, Any]
                try:
                    if payload["tool"] == "reverse-stress":
                        task_result = reverse_stress(
                            decimal(inputs["notional"]),
                            decimal(inputs["loss_threshold"]),
                            [decimal(x) for x in inputs["returns"]],
                            [decimal(x) for x in inputs["spreads"]],
                            [decimal(x) for x in inputs["slippages"]],
                        )
                    elif payload["tool"] == "capacity":
                        task_result = capacity(
                            [(decimal(x[0]), decimal(x[1])) for x in inputs["levels"]],
                            decimal(inputs["qty"]),
                            inputs["side"],
                            decimal(inputs["reference_price"]),
                        )
                    else:
                        task_result = score(
                            [
                                Forecast(
                                    x["case_id"],
                                    decimal(x["probability"])
                                    if x["probability"] is not None
                                    else None,
                                    x["outcome"],
                                )
                                for x in inputs["forecasts"]
                            ]
                        )
                    observation = {"status": "computed", "result": task_result}
                except (ValueError, KeyError, TypeError) as exc:
                    observation = {"status": "failed", "error": type(exc).__name__}
                for _ in range(5):
                    try:
                        return self.action(
                            actor,
                            resource_id,
                            "result",
                            {
                                "task_id": payload["task_id"],
                                "tool": payload["tool"],
                                "input_hash": digest(inputs),
                                "inputs": inputs,
                                "observation": observation,
                                "external_spend": False,
                            },
                            reserved["version"],
                        )
                    except Conflict:
                        reserved = self.get(actor, resource_id)
                raise Conflict(
                    "Calculation completed but result append conflicted; reservation and task ID remain in ledger for recovery"
                )
            if action == "reserve":
                cost = decimal(payload["cost"])
                if (
                    state["state"] == "closed"
                    or cost < 0
                    or len(reservations) >= p["max_tasks"]
                    or sum((decimal(e["cost"]) for e in reservations), D(0)) + cost
                    > decimal(p["budget"])
                ):
                    raise Conflict("Experiment budget/task limit exhausted")
                task_id = str(payload.get("task_id", ""))
                if not task_id or any(e["task_id"] == task_id for e in reservations):
                    raise Conflict("Unique task ID required")
                return self._append(
                    actor, state, "reserved", {"cost": str(cost), "task_id": task_id}, expected
                )
            if action == "result":
                if state["state"] == "closed":
                    raise Conflict("Experiment is closed")
                ids = {e["task_id"] for e in reservations}
                if payload.get("task_id") not in ids or any(
                    e["kind"] == "result" and e["data"]["task_id"] == payload["task_id"]
                    for e in state["history"]
                ):
                    raise Conflict("Unreserved or completed task")
                return self._append(actor, state, "result", payload, expected)
            if action == "close":
                return self._append(actor, state, "closed", {"state": "closed"}, expected)
        if kind == "review" and action == "attest":
            if actor.user_id != p["reviewer_id"]:
                raise Forbidden("Assigned reviewer required")
            if (
                state["state"] == "attested"
                or not payload.get("findings")
                or not payload.get("evidence_ids")
            ):
                raise Conflict("Review already recorded or evidence absent")
            return self._append(
                actor,
                state,
                "attested",
                {"state": "attested", "attestation": payload, "independence_verified": False},
                expected,
            )
        if kind == "partner" and action == "observation":
            if not owner or state["state"] == "consent_withdrawn":
                raise Forbidden("Partner owner/active consent required")
            if not payload.get("metric") or not payload.get("evidence"):
                raise DomainError("Observed metric and provenance required")
            return self._append(actor, state, "observation", payload, expected)
        if kind == "partner" and action == "withdraw_consent":
            if not owner:
                raise Forbidden("Partner owner required")
            return self._append(
                actor, state, "consent_withdrawn", {"state": "consent_withdrawn"}, expected
            )
        if kind == "incident" and action in ("acknowledge", "correct", "close"):
            actor.require("owner", "reviewer")
            allowed = {
                "acknowledge": ({"draft"}, "acknowledged"),
                "correct": ({"acknowledged"}, "corrected"),
                "close": ({"corrected"}, "closed"),
            }
            origins, target = allowed[action]
            if state["state"] not in origins:
                raise Conflict("Incident transition out of order")
            if action == "correct" and (
                not payload.get("correction") or not payload.get("evidence_ids")
            ):
                raise DomainError("Correction and supporting evidence required")
            return self._append(
                actor,
                state,
                action,
                {"state": target, "details": payload, "notification_status": "pending_delivery"},
                expected,
            )
        raise DomainError("Unsupported action for resource")

    def league_results(self, actor: Actor, resource_id: str) -> dict[str, Any]:
        state = self._state(actor, resource_id)
        p = state["payload"]
        self.get(actor, resource_id)
        if state["kind"] != "league" or state["state"] != "resolved":
            raise Conflict("League not resolved")
        outcomes = next(
            e["data"]["outcomes"] for e in reversed(state["history"]) if e["kind"] == "resolved"
        )
        last: dict[tuple[str, str], dict[str, Any]] = {}
        for e in state["history"]:
            if e["kind"] == "forecast":
                last[(e["actor"], e["data"]["forecast"]["case_id"])] = e["data"]["forecast"]
        return {
            member: score(
                [
                    Forecast(
                        case,
                        decimal(last[(member, case)]["probability"])
                        if (member, case) in last
                        else None,
                        outcomes[case],
                    )
                    for case in p["case_ids"]
                ]
            )
            for member in p["members"]
        }

    def history(self, actor: Actor, resource_id: str) -> list[dict[str, Any]]:
        self.get(actor, resource_id)
        state = self._state(actor, resource_id)
        if state["kind"] in ("committee", "league") and state["state"] not in (
            "closed",
            "resolved",
        ):
            return [
                e
                for e in state["history"]
                if e["kind"] not in ("ballot", "forecast") or e["actor"] == actor.user_id
            ]
        if state["kind"] == "blind_session":
            return [
                {k: v for k, v in e.items() if k != "data"}
                | {"data": {"redacted": "Blind exercise raw rows are not exported through history"}}
                for e in state["history"]
            ]
        if state["kind"] == "source":
            authorize([self.source(actor, resource_id)], actor.tenant, "export", now())
        return list(state["history"])

    def export(self, actor: Actor) -> dict[str, Any]:
        actor.require("owner")
        resources = []
        for item in self.list_resources(actor):
            if item["kind"] == "source":
                try:
                    authorize([self.source(actor, item["id"])], actor.tenant, "export", now())
                except Forbidden:
                    continue
            if item["kind"] in ("thesis", "failure"):
                ids = item["payload"].get("source_ids", item["payload"].get("evidence_ids", []))
                try:
                    for identity in ids:
                        authorize([self.source(actor, identity)], actor.tenant, "export", now())
                except Forbidden:
                    continue
            resources.append({"resource": item, "history": self.history(actor, item["id"])})
        return {
            "schema_version": "brenna33-1",
            "tenant": actor.tenant,
            "resources": resources,
            "ledger_integrity_valid": self.store.verify(actor.tenant),
            "external_timestamp_verified": False,
            "complete_raw_ledger": False,
            "notice": "Export redacts unrevealed peer submissions, blind future rows and unlicensed sources; whole-chain independent verification requires a separately authorized full-ledger review.",
        }

    def failure_search(self, actor: Actor, tags: set[str]) -> list[dict[str, Any]]:
        return search_failures(
            [r["payload"] | {"id": r["id"]} for r in self.list_resources(actor, "failure")], tags
        )
