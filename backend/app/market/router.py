"""Market Intelligence FastAPI router under /api/v1/market/*."""
from __future__ import annotations

import json
from datetime import datetime
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.market.service import (
    PaperBroker,
    compute_microstructure,
    evaluate_ml_walk_forward,
    ingest_spot_bars,
    war_room_synthesis,
)
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.security import AuthContext, authenticate_request, enforce_product_access
from quant.microstructure import Quote, Trade, congressional_disclosures_as_of, sec_filings_as_of
from quant.replay_metrics import ReplayInput, calculate_replay_metrics

router = APIRouter(prefix="/api/v1/market", tags=["market"])
_BROKER = PaperBroker()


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


def _get_market_auth(request: Request, db: Session = Depends(_get_db)) -> AuthContext:
    auth = authenticate_request(request, db, request.app.state.settings)
    enforce_product_access(db, auth, ProductKey.MARKET)
    return auth


class SpotIngestBody(BaseModel):
    symbol: str
    ohlcv: list[list[Any]]
    has_trades: bool = False


@router.post("/spot/ingest")
def m01_ingest(body: SpotIngestBody, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    return ingest_spot_bars(body.ohlcv, symbol=body.symbol, has_trades=body.has_trades).model_dump()


class ReplayBody(BaseModel):
    replay: ReplayInput


@router.post("/replay/run")
async def m05_replay(request: Request, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    replay = ReplayInput.model_validate_json(await request.body())
    return calculate_replay_metrics(replay).model_dump(mode="json")


@router.get("/war-room/stream")
def m07_war_room(topic: str, ref: str = "sec:13F-TEST-01", _auth: AuthContext = Depends(_get_market_auth)) -> StreamingResponse:
    turns = war_room_synthesis(topic, [ref])

    def _gen():
        for turn in turns:
            yield f"data: {json.dumps(turn)}\n\n"

    return StreamingResponse(_gen(), media_type="text/event-stream")


class PaperOrderBody(BaseModel):
    symbol: str
    side: str
    notional_usd: str
    instrument_type: str = "spot"
    leverage: str = "1"


@router.post("/paper-broker/orders")
def m08_order(body: PaperOrderBody, auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    return _BROKER.submit_paper_order(
        tenant_id=str(auth.tenant_id),
        symbol=body.symbol,
        side=body.side,
        notional_usd=Decimal(body.notional_usd),
        instrument_type=body.instrument_type,
        leverage=Decimal(body.leverage),
    )


@router.post("/paper-broker/kill-switch")
def m08_kill_switch(active: bool = True, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, bool]:
    if active:
        _BROKER.trip_kill_switch()
    else:
        _BROKER.reset_kill_switch()
    return {"kill_switch_active": _BROKER.kill_switch_active}
