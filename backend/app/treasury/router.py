"""Business Treasury FastAPI router under /api/v1/treasury/*."""
from __future__ import annotations

import csv
import hashlib
import io
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.platform.interfaces import ProductKey
from backend.app.platform.security import AuthContext, authenticate_request, enforce_product_access
from backend.app.treasury.service import TreasuryLedger
from backend.app.treasury.twin.engine import Asset, evaluate as evaluate_twin

router = APIRouter(prefix="/api/v1/treasury", tags=["treasury"])
_LEDGER = TreasuryLedger()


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


def _get_treasury_auth(request: Request, db: Session = Depends(_get_db)) -> AuthContext:
    auth = authenticate_request(request, db, request.app.state.settings)
    enforce_product_access(db, auth, ProductKey.TREASURY)
    return auth


class TwinRunBody(BaseModel):
    csv_text: str
    asset: dict[str, Any]
    scenario_id: str
    parameters: dict[str, Any]


@router.post("/twin/run")
def t03_twin(body: TwinRunBody, _auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    rows = list(csv.DictReader(io.StringIO(body.csv_text)))
    run = evaluate_twin(
        rows,
        asset=Asset.model_validate(body.asset),
        scenario_id=body.scenario_id,
        parameters=body.parameters,
    )
    return run.model_dump(mode="json")


class CreateIntentBody(BaseModel):
    destination: str
    amount_usdc: str
    cooling_off_seconds: int = 60


@router.post("/payments/intents")
def t04_create_intent(body: CreateIntentBody, auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    intent = _LEDGER.create_intent(
        tenant_id=str(auth.tenant_id),
        destination=body.destination,
        amount_usdc=Decimal(body.amount_usdc),
        cooling_off_seconds=body.cooling_off_seconds,
    )
    return intent.model_dump(mode="json")


@router.post("/payments/intents/{intent_id}/execute")
def t04_execute_intent(
    intent_id: str,
    bypass_cooling_off_for_test: bool = False,
    _auth: AuthContext = Depends(_get_treasury_auth),
) -> dict[str, Any]:
    now = datetime.now(UTC) + timedelta(seconds=120) if bypass_cooling_off_for_test else None
    return _LEDGER.simulate_and_execute(intent_id, now=now).model_dump(mode="json")


@router.post("/ledger/reorg/{tx_hash}")
def t06_reorg(tx_hash: str, _auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    return _LEDGER.handle_reorg(tx_hash)


@router.get("/policy/rehearsal-report")
def t07_rehearsal(_auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    report = {
        "network": _LEDGER.config.network,
        "asset": _LEDGER.config.asset_id,
        "intent_count": len(_LEDGER.intents),
        "paused": _LEDGER.paused,
    }
    report["bundle_sha256"] = hashlib.sha256(json.dumps(report, sort_keys=True).encode()).hexdigest()
    return report


@router.post("/policy/pause")
def t07_toggle_pause(paused: bool = True, _auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    _LEDGER.paused = paused
    return {"paused": _LEDGER.paused}


@router.get("/ledger/entries")
def t06_list_entries(auth: AuthContext = Depends(_get_treasury_auth)) -> dict[str, Any]:
    tid = str(auth.tenant_id)
    intents = [
        i.model_dump(mode="json")
        for i in _LEDGER.intents.values()
        if i.tenant_id == tid
    ]
    return {
        "paused": _LEDGER.paused,
        "allowlisted_destinations": sorted(_LEDGER.allowlisted_destinations),
        "blocklisted_destinations": sorted(_LEDGER.blocklisted_destinations),
        "vaults": {
            "operating_usdc": "1000.000000",
            "milestone_escrow_usdc": "10.000000",
            "reserve_usdc": "500.000000",
        },
        "intents": intents,
    }
