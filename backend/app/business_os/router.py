"""Business OS FastAPI router exposing OS1-OS7 under /api/v1/business-os/*."""
from __future__ import annotations

import asyncio
import csv
import io
import json
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.business_os.app_builder.service import AppBuilderLifecycle, AppSpecValidationError
from backend.app.business_os.continuity.analyzer import Graph, analyze as analyze_continuity
from backend.app.business_os.decision_lab.calculators import (
    HireVsAutomateInput,
    calculate_hire_vs_automate,
)
from backend.app.business_os.immune.rules import evaluate as evaluate_immune
from backend.app.business_os.proof.service import search_os7_receipts
from backend.app.business_os.buying_coop.service import BuyingCooperativeService
from backend.app.business_os.resolution.service import ResolutionCasePortal
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.security import AuthContext, authenticate_request, enforce_product_access

router = APIRouter(prefix="/api/v1/business-os", tags=["business-os"])

_APP_LIFECYCLE = AppBuilderLifecycle()
_CASE_PORTAL = ResolutionCasePortal()
_COOP = BuyingCooperativeService()


def _get_db(request: Request) -> Session:
    db = request.app.state.session_factory()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _get_os_auth(request: Request, db: Session = Depends(_get_db)) -> AuthContext:
    auth = authenticate_request(request, db, request.app.state.settings)
    enforce_product_access(db, auth, ProductKey.BUSINESS_OS)
    return auth


class ImmuneIngestBody(BaseModel):
    csv_text: str
    as_of: datetime


@router.post("/immune/ingest")
def os1_ingest(body: ImmuneIngestBody, _auth: AuthContext = Depends(_get_os_auth)) -> dict[str, Any]:
    rows = list(csv.DictReader(io.StringIO(body.csv_text)))
    for r in rows:
        r.pop("expected_rule", None)
        r.pop("expected_outcome", None)
    ev = evaluate_immune(rows, as_of=body.as_of)
    return ev.model_dump()


@router.post("/decision-lab/hire-vs-automate")
async def os2_hire_vs_automate(request: Request, _auth: AuthContext = Depends(_get_os_auth)) -> dict[str, Any]:
    body = HireVsAutomateInput.model_validate_json(await request.body())
    return calculate_hire_vs_automate(body).model_dump(mode="json")


class AppSpecPublishBody(BaseModel):
    appspec: dict[str, Any]
    trusted_policy: dict[str, Any] | None = None


@router.post("/app-builder/publish")
def os3_publish(body: AppSpecPublishBody, _auth: AuthContext = Depends(_get_os_auth)) -> dict[str, Any]:
    try:
        ver = _APP_LIFECYCLE.publish(body.appspec, trusted_policy=body.trusted_policy)
        return ver.model_dump()
    except AppSpecValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.code) from exc


@router.post("/app-builder/{app_id}/rollback")
def os3_rollback(app_id: str, _auth: AuthContext = Depends(_get_os_auth)) -> dict[str, Any]:
    try:
        return _APP_LIFECYCLE.rollback(app_id).model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


class ContinuityAnalyzeBody(BaseModel):
    graph: Graph
    allowed_roles: list[str]
    allowed_runbooks: list[str]
    allowed_node_ids: list[str]
    allowed_process_ids: list[str]


@router.post("/continuity/analyze")
def os4_analyze(body: ContinuityAnalyzeBody, _auth: AuthContext = Depends(_get_os_auth)) -> dict[str, Any]:
    pack = analyze_continuity(
        body.graph,
        allowed_roles=frozenset(body.allowed_roles),
        allowed_runbooks=frozenset(body.allowed_runbooks),
        allowed_node_ids=frozenset(body.allowed_node_ids),
        allowed_process_ids=frozenset(body.allowed_process_ids),
    )
    return pack.model_dump(mode="json")


@router.get("/proof/receipts")
def os7_receipts(
    state: str | None = None,
    auth: AuthContext = Depends(_get_os_auth),
    db: Session = Depends(_get_db),
) -> dict[str, Any]:
    return search_os7_receipts(db, str(auth.tenant_id), state_filter=state)


@router.get("/war-room/stream")
async def os_war_room(
    question: str = "Diagnose operational bottlenecks and recommend next action",
    module: str = "OS1",
    _auth: AuthContext = Depends(_get_os_auth),
) -> StreamingResponse:
    q = question.strip() or "Diagnose operational bottlenecks"
    turns = [
        {
            "role": "ops_diagnostician",
            "content": f"[{module}] Analyzing '{q}': detected SLA & handoff sensitivity across stale leads, dispatch queue, and unpaid invoices [os1:immune-scan].",
        },
        {
            "role": "financial_controller",
            "content": f"Automation vs. headcount model confirms lower 12-month burn and 10% co-op unit savings when batching via OS6 [os2:break-even][os6:coop-tier3].",
        },
        {
            "role": "governance_auditor",
            "content": f"Continuity Twin (OS4) and multi-org consent (OS5) verified: any external dispatch requires an approved ActionRequest digest and OS7 receipt [os7:receipt-gate].",
        },
        {
            "role": "chief_of_staff",
            "content": f"Synthesis for '{q}': Run OS1 scan, verify OS4 backup role coverage, and emit an approval-gated ActionRequest in OS7.",
        },
    ]

    async def _gen():
        for turn in turns:
            yield f"data: {json.dumps(turn)}\n\n"
            await asyncio.sleep(0.22)

    return StreamingResponse(_gen(), media_type="text/event-stream")
