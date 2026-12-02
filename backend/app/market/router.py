"""Market Intelligence FastAPI router under /api/v1/market/*."""
from __future__ import annotations

import asyncio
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
    list_crypto_spot_assets,
    list_pit_events,
    war_room_synthesis,
)
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.security import AuthContext, authenticate_request, enforce_product_access
from quant.engine.contracts import Book as EngineBook, Candle as EngineCandle, D, Trade as EngineTrade
from quant.engine.microstructure import event_shock, ofi as engine_ofi, skew_25d, tbsr as engine_tbsr
from quant.engine.receipts import GENESIS, seal as seal_receipt, verify_chain
from quant.engine.research import postmortem, stablecoin_signed_units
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
async def m07_war_room(
    topic: str,
    ref: str = "sec:13F-TEST-01",
    question: str = "",
    _auth: AuthContext = Depends(_get_market_auth),
) -> StreamingResponse:
    prompt_topic = f"{topic} ({question.strip()})" if question.strip() else topic
    turns = war_room_synthesis(prompt_topic, [ref])

    async def _gen():
        for turn in turns:
            yield f"data: {json.dumps(turn)}\n\n"
            await asyncio.sleep(0.22)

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


@router.get("/assets")
def list_spot_assets(
    trend: str | None = None,
    q: str | None = None,
    _auth: AuthContext = Depends(_get_market_auth),
) -> dict[str, Any]:
    assets = list_crypto_spot_assets(trend=trend, query=q)
    return {"assets": assets, "count": len(assets), "mode": "spot_simulation"}


@router.get("/paper-broker/orders")
def list_paper_orders(auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    orders = _BROKER.list_orders(tenant_id=str(auth.tenant_id))
    return {"orders": orders, "kill_switch_active": _BROKER.kill_switch_active}


@router.get("/paper-broker/portfolio")
def get_paper_portfolio(auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    return _BROKER.portfolio(tenant_id=str(auth.tenant_id))


@router.get("/pit-events")
def get_pit_events(
    as_of: str = "2026-12-01T12:00:00Z",
    _auth: AuthContext = Depends(_get_market_auth),
) -> dict[str, Any]:
    events = list_pit_events(as_of=as_of)
    return {"as_of": as_of, "events": events, "count": len(events)}


@router.post("/ml/walk-forward")
async def m06_walk_forward(request: Request, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    payload = await request.json()
    train_end = datetime.fromisoformat(payload["train_end"].replace("Z", "+00:00"))
    test_start = datetime.fromisoformat(payload["test_start"].replace("Z", "+00:00"))
    replay = ReplayInput.model_validate_json(json.dumps(payload["replay"]))
    return evaluate_ml_walk_forward(
        train_end=train_end,
        test_start=test_start,
        model_replay=replay,
    )


@router.get("/multi-feed-telemetry")
def m09_multi_feed_telemetry(
    symbol: str = "BTC-USD",
    _auth: AuthContext = Depends(_get_market_auth),
) -> dict[str, Any]:
    """Compute multi-venue institutional microstructure & 24h post-mortem via quant.engine."""
    from datetime import UTC, timedelta

    is_eth = symbol.upper().startswith("ETH")
    pair = "ETH/USD" if is_eth else "BTC/USD"
    now = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)
    ref_px = D("3428.00") if is_eth else D("93750.00")
    cur_px = D("3485.20") if is_eth else D("96420.50")

    b0 = EngineBook.model_validate(
        dict(symbol=pair, ts=now - timedelta(seconds=2), bid=str(cur_px - D("1.5")), ask=str(cur_px + D("1.5")), bid_size="14.2", ask_size="9.8")
    )
    b1 = EngineBook.model_validate(
        dict(symbol=pair, ts=now, bid=str(cur_px - D("1.0")), ask=str(cur_px + D("1.5")), bid_size="18.6", ask_size="7.4")
    )
    ofi_val = engine_ofi(b0, b1)
    tbsr_val = engine_tbsr(
        [
            EngineTrade(ts=now - timedelta(seconds=3), price=cur_px, qty=D("12.4"), side="BUY"),
            EngineTrade(ts=now - timedelta(seconds=1), price=cur_px, qty=D("8.0"), side="SELL"),
        ]
    )
    poly_shock = event_shock(D("0.51"), D("0.62") if not is_eth else D("0.56"), timedelta(minutes=11), D("480000"), D("210000"))
    skew_val = skew_25d(
        [
            (D("0.20"), D("54.2"), "C"),
            (D("0.30"), D("57.8"), "C"),
            (D("-0.20"), D("51.0") if not is_eth else D("56.4"), "P"),
            (D("-0.30"), D("55.2") if not is_eth else D("60.8"), "P"),
        ]
    )
    erc20_net = stablecoin_signed_units([("mint", D("185000000")), ("burn", D("42500000"))])

    sealed_at = now - timedelta(hours=24)
    envelope = {"pair": pair, "sealed_at": sealed_at, "reference_price": ref_px, "regime": "spot_1x_simulation"}
    receipt_hash = seal_receipt(envelope, GENESIS)
    chain_valid = verify_chain([{"prev_hash": GENESIS, "envelope": envelope, "sha256_hash": receipt_hash}])
    pm = postmortem(
        sealed_at,
        ref_px,
        [
            EngineCandle(
                symbol=pair,
                ts=now,
                available_at=now,
                open=cur_px,
                high=cur_px + D("45"),
                low=cur_px - D("35"),
                close=cur_px,
                volume=D("140"),
            )
        ],
    )
    return {
        "symbol": symbol,
        "engine_scope_pair": pair,
        "data_provenance": "deterministic_fixture_simulation",
        "feeds": {
            "coinbase_spot": {
                "status": "healthy_fixture",
                "ofi_base_units": str(ofi_val),
                "tbsr_ratio": str(tbsr_val) if tbsr_val is not None else None,
                "vpin_note": "Signed-trade bucket proxy (not bulk-classified VPIN)",
            },
            "polymarket_macro": {
                "status": "healthy_fixture",
                "window": "15m causal + >=2.0x volume burst",
                "shock_alert": poly_shock,
                "prob_shift_pp": "+11.0 pp" if not is_eth else "+5.0 pp",
            },
            "deribit_options": {
                "status": "healthy_fixture",
                "signed_25d_skew_iv_pts": str(skew_val) if skew_val is not None else None,
                "methodology": "Interpolated signed 25-delta call minus put IV (no dealer gamma sign assumed)",
            },
            "ethereum_erc20": {
                "status": "finalized_checkpoint_fixture",
                "net_mint_burn_units": str(erc20_net),
                "unit_notice": "Raw ERC-20 token units across finalized blocks; not proof of spot demand inflow",
            },
        },
        "receipt_chain": {
            "prev_hash": GENESIS[:16] + "...",
            "sha256_hash": receipt_hash,
            "chain_verified": chain_valid,
            "postmortem_24h": pm,
        },
    }


@router.get("/live-feed-probe")
def m10_live_feed_probe(
    symbol: str = "BTC-USD",
    allow_network: bool = True,
    _auth: AuthContext = Depends(_get_market_auth),
) -> dict[str, Any]:
    """Probe public Coinbase, Polymarket, and Deribit schemas with deterministic offline fallback."""
    from backend.app.market.live_connectors import probe_public_feeds

    return probe_public_feeds(symbol=symbol, allow_network=allow_network)


@router.post("/replay/compare-strategies")
async def m11_compare_strategies(request: Request, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    from backend.app.market.service import compare_four_strategies

    payload = await request.json()
    return compare_four_strategies(
        symbol=str(payload.get("symbol", "BTC-USD")),
        scenario=str(payload.get("scenario", "steady_accumulation")),
    )


@router.post("/war-room/validate-claims")
async def m12_validate_claims(request: Request, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    from backend.app.market.service import validate_numerical_claims

    payload = await request.json()
    return validate_numerical_claims(
        symbol=str(payload.get("symbol", "BTC-USD")),
        claims=list(payload.get("claims", [])),
    )


@router.post("/research33/dsr-gate")
async def m13_dsr_gate(request: Request, _auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    """Evaluate Bailey & Lopez de Prado Deflated Sharpe Ratio across recorded trial count."""
    from quant.engine.multiple_testing import deflated_sharpe_ratio

    p = await request.json()
    return deflated_sharpe_ratio(
        observed_sharpe=Decimal(str(p.get("observed_sharpe", "1.85"))),
        num_trials=int(p.get("num_trials", 24)),
        sample_length=int(p.get("sample_length", 180)),
        trial_sharpe_std=Decimal(str(p.get("trial_sharpe_std", "0.55"))),
        skewness=Decimal(str(p.get("skewness", "-0.35"))),
        kurtosis=Decimal(str(p.get("kurtosis", "4.80"))),
    )


@router.get("/research33/scorecard")
def m14_gold_standard_scorecard(_auth: AuthContext = Depends(_get_market_auth)) -> dict[str, Any]:
    """Return the 5-dimension recurring Gold-Standard Auditable Research Scorecard."""
    return {
        "positioning": "BrennaAI is an auditable crypto research desk: every conclusion has evidence, every forecast has an outcome, and every limitation stays visible.",
        "dimensions": [
            {
                "dimension": "Research Reliability",
                "metrics": "100% deterministic numeric claim binding · 0 unflagged unsupported numbers · explicit correction history",
                "status": "enforced_in_code",
            },
            {
                "dimension": "Forecast Quality",
                "metrics": "Brier & log-score calibration bins · explicit abstention coverage · paired incremental contribution (#18)",
                "status": "engine_verified_awaiting_forward_sample",
            },
            {
                "dimension": "Robustness",
                "metrics": "Reverse stress grid (#26) · depth-walking order-size capacity (#9) · Deflated Sharpe Ratio trial penalty (#7)",
                "status": "enforced_in_code",
            },
            {
                "dimension": "Operational Quality",
                "metrics": "Exchange vs. local arrival timestamps (#2) · append-only SHA-256 tenant event chain · model health demotion (#5)",
                "status": "enforced_in_code",
            },
            {
                "dimension": "Customer Usefulness",
                "metrics": "Material-change daily triage (#14) · cost-aware false-alarm policy (#20) · sealed committee dissent (#27)",
                "status": "pilot_measurement_ready",
            },
        ],
    }
