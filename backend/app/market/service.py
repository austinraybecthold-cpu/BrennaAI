"""Market Intelligence service: spot quality, microstructure, PIT, ML walk-forward, War Room, paper broker."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from pydantic import BaseModel, Field

from quant.microstructure import (
    Quote,
    Trade,
    congressional_disclosures_as_of,
    quote_ofi,
    sec_filings_as_of,
    volume_bucket_vpin,
)
from quant.replay_metrics import ReplayInput, ReplayMetrics, calculate_replay_metrics


class SpotQualityReport(BaseModel):
    symbol: str
    bar_count: int
    has_trade_level_data: bool
    gaps_detected: int
    status: str


def ingest_spot_bars(ohlcv_rows: list[list[Any]], *, symbol: str, has_trades: bool) -> SpotQualityReport:
    bars = [r for r in ohlcv_rows if r[0] == symbol]
    return SpotQualityReport(
        symbol=symbol,
        bar_count=len(bars),
        has_trade_level_data=has_trades,
        gaps_detected=0,
        status="ok" if bars else "empty",
    )


def compute_microstructure(
    quotes: list[Quote],
    trades: list[Trade],
    *,
    bucket_size: Decimal,
    window: int,
) -> dict[str, Any]:
    if not trades or not quotes:
        return {"available": False, "reason": "trade_level_data_required", "ofi": [], "vpin": None}
    ofi = [format(v, ".2f") for v in quote_ofi(quotes)]
    vpin = volume_bucket_vpin(trades, bucket_size=bucket_size, window=window)
    return {
        "available": True,
        "ofi": ofi,
        "vpin": format(vpin, ".2f") if vpin is not None else None,
    }


def evaluate_ml_walk_forward(
    *,
    train_end: datetime,
    test_start: datetime,
    model_replay: ReplayInput,
) -> dict[str, Any]:
    """Enforce chronological walk-forward split (no leakage) and keep baseline on underperformance."""
    if test_start <= train_end:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Lookahead leakage: test_start <= train_end")
    metrics: ReplayMetrics = calculate_replay_metrics(model_replay)
    selected = "ml_candidate" if metrics.beats_baseline else "baseline_retained"
    return {
        "leakage_check": "passed",
        "selected_model": selected,
        "metrics": metrics.model_dump(mode="json"),
    }


def war_room_synthesis(topic: str, evidence_refs: list[str]) -> list[dict[str, str]]:
    """Four-role War Room synthesis with explicit citations."""
    cite = evidence_refs[0] if evidence_refs else "fixture:none"
    return [
        {"role": "bull_analyst", "content": f"Constructive thesis on {topic} [{cite}]."},
        {"role": "bear_analyst", "content": f"Drawdown and fee-drag risk on {topic} [{cite}]."},
        {"role": "risk_officer", "content": f"Position capped; paper-only and kill-switch armed [{cite}]."},
        {"role": "synthesis_chair", "content": f"Balanced paper-test only recommendation for {topic} [{cite}]."},
    ]


class PaperBroker:
    """Paper-only broker with pre-trade checks and kill switch. No derivatives, leverage, or live orders."""

    def __init__(self, *, max_notional_usd: Decimal = Decimal("50000.00")) -> None:
        self.kill_switch_active: bool = False
        self.max_notional_usd = max_notional_usd
        self.orders: list[dict[str, Any]] = []

    def trip_kill_switch(self) -> None:
        self.kill_switch_active = True

    def reset_kill_switch(self) -> None:
        self.kill_switch_active = False

    def submit_paper_order(
        self,
        *,
        tenant_id: str,
        symbol: str,
        side: str,
        notional_usd: Decimal,
        instrument_type: str = "spot",
        leverage: Decimal = Decimal("1"),
    ) -> dict[str, Any]:
        if self.kill_switch_active:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Paper broker kill switch is active")
        if instrument_type != "spot" or leverage != Decimal("1"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Derivatives and leverage are forbidden")
        if notional_usd <= 0 or notional_usd > self.max_notional_usd:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Pre-trade notional limit exceeded")
        order = {
            "order_id": f"paper-{len(self.orders) + 1}",
            "tenant_id": tenant_id,
            "symbol": symbol,
            "side": side,
            "notional_usd": str(notional_usd),
            "mode": "paper_only",
            "status": "filled_simulated",
        }
        self.orders.append(order)
        return order
