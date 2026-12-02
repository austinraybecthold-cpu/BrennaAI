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


def validate_numerical_claims(symbol: str, claims: list[dict[str, Any]]) -> dict[str, Any]:
    """Bind specialist numerical assertions against stored observation fields within explicit tolerance."""
    asset = next((a for a in CRYPTO_SPOT_ASSETS if a["symbol"] == symbol), CRYPTO_SPOT_ASSETS[0])
    results = []
    all_ok = True
    for item in claims:
        field = str(item.get("field", ""))
        claimed = Decimal(str(item.get("claimed_value", "0")))
        tol = Decimal(str(item.get("tolerance", "0.01")))
        if field not in asset or not isinstance(asset[field], (int, float, Decimal)):
            all_ok = False
            results.append({"field": field, "verified": False, "reason": "unknown_or_non_numeric_field"})
            continue
        actual = Decimal(str(asset[field]))
        drift = abs(claimed - actual)
        ok = drift <= tol
        all_ok = all_ok and ok
        results.append(
            {
                "field": field,
                "claimed": str(claimed),
                "authoritative": str(actual),
                "drift": str(drift),
                "verified": ok,
            }
        )
    return {
        "symbol": asset["symbol"],
        "citation_id": f"obs:{asset['symbol'].lower()}:spot_v1",
        "all_bound_verified": all_ok,
        "checks": results,
        "notice": "Deterministic claim-to-observation value binding; LLMs never self-certify math.",
    }


def compare_four_strategies(symbol: str = "BTC-USD", scenario: str = "steady_accumulation") -> dict[str, Any]:
    """Run cost-aware chronological replay across all 4 transparent baselines under a labeled scenario."""
    from datetime import UTC, timedelta
    from quant.engine.backtest import run as run_engine_backtest
    from quant.engine.contracts import Candle as EngineCandle, D

    is_eth = symbol.upper().startswith("ETH")
    pair = "ETH/USD" if is_eth else "BTC/USD"
    base_px = D("3350") if is_eth else D("92000")
    step = D("14") if is_eth else D("320")
    t0 = datetime(2026, 11, 1, 0, 0, tzinfo=UTC)

    candles: list[EngineCandle] = []
    for i in range(36):
        ts = t0 + timedelta(hours=i * 4)
        if scenario == "liquidity_cascade":
            shock = -step * D(6) if 18 <= i <= 23 else step * D(i % 5)
            op = max(base_px * D("0.75"), base_px + step * D(i // 2) + shock)
        elif scenario == "macro_rate_shock":
            wave = step * D(4) if i % 4 < 2 else -step * D(3)
            op = max(base_px * D("0.80"), base_px + wave + step * D(i // 3))
        else:
            op = base_px + step * D(i) - (step * D(2) if i % 6 == 0 else D(0))
        cl = op + (step if i % 3 != 0 else -step / D(2))
        hi = max(op, cl) + step / D(2)
        lo = min(op, cl) - step / D(2)
        candles.append(
            EngineCandle(
                symbol=pair,
                ts=ts,
                available_at=ts,
                open=op,
                high=hi,
                low=lo,
                close=cl,
                volume=D("35"),
            )
        )

    rows = []
    raw_runs: dict[str, dict[str, Any]] = {}
    for strat in ("trend", "mean_reversion", "breakout", "buy_hold"):
        res = run_engine_backtest(
            candles,
            strategy=strat,  # type: ignore[arg-type]
            lookback=10,
            initial=D("10000"),
            fee_bps=D("5"),
            spread_bps=D("4"),
            slippage_bps=D("2"),
        )
        raw_runs[strat] = res

    bh_ret = Decimal(str(raw_runs["buy_hold"]["net_return"]))
    for strat in ("trend", "mean_reversion", "breakout", "buy_hold"):
        r = raw_runs[strat]
        net_ret = Decimal(str(r["net_return"]))
        max_dd = Decimal(str(r["max_drawdown"]))
        sharpe = Decimal(str(r["sharpe"])) if r["sharpe"] is not None else None
        sortino = Decimal(str(r["sortino"])) if r["sortino"] is not None else None
        rows.append(
            {
                "strategy": strat,
                "net_return_pct": f"{(net_ret * Decimal('100')):.2f}%",
                "max_drawdown_pct": f"{(max_dd * Decimal('100')):.2f}%",
                "sharpe": f"{sharpe:.2f}" if sharpe is not None else "0.00",
                "sortino": f"{sortino:.2f}" if sortino is not None else "0.00",
                "costs_usd": f"{Decimal(str(r['costs'])):.2f}",
                "beats_buy_hold": net_ret > bh_ret if strat != "buy_hold" else False,
            }
        )
    return {
        "symbol": symbol,
        "engine_pair": pair,
        "scenario": scenario,
        "provenance": "synthetic_stress_scenario_fixture",
        "limitation_notice": "Labeled stress scenario for cost-drag & regime comparison; not historical L2 depth or guaranteed live alpha.",
        "strategies": rows,
    }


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

    def list_orders(self, *, tenant_id: str) -> list[dict[str, Any]]:
        return [o for o in self.orders if o["tenant_id"] == tenant_id]

    def portfolio(self, *, tenant_id: str) -> dict[str, Any]:
        price_map = {a["symbol"]: Decimal(str(a["spot_price"])) for a in CRYPTO_SPOT_ASSETS}
        cash = Decimal("100000.00")
        positions: dict[str, dict[str, Decimal]] = {}
        for o in self.list_orders(tenant_id=tenant_id):
            sym = o["symbol"]
            notional = Decimal(str(o["notional_usd"]))
            ref_price = price_map.get(sym, Decimal("100.00"))
            qty = notional / ref_price
            pos = positions.setdefault(sym, {"units": Decimal("0"), "cost_usd": Decimal("0")})
            if o["side"] == "buy":
                cash -= notional
                pos["units"] += qty
                pos["cost_usd"] += notional
            else:
                cash += notional
                pos["units"] -= qty
                pos["cost_usd"] -= notional

        holdings = []
        market_value_total = Decimal("0")
        for sym, pos in positions.items():
            if pos["units"] == 0:
                continue
            mark = price_map.get(sym, Decimal("100.00"))
            mv = pos["units"] * mark
            market_value_total += mv
            avg_entry = (pos["cost_usd"] / pos["units"]) if pos["units"] != 0 else mark
            unrealized = mv - pos["cost_usd"]
            holdings.append({
                "symbol": sym,
                "units": f"{pos['units']:.6f}",
                "avg_entry_usd": f"{avg_entry:.2f}",
                "mark_price_usd": f"{mark:.2f}",
                "market_value_usd": f"{mv:.2f}",
                "unrealized_pnl_usd": f"{unrealized:.2f}",
            })
        total_equity = cash + market_value_total
        spot_weight_pct = (market_value_total / total_equity * Decimal("100")) if total_equity > 0 else Decimal("0")
        return {
            "starting_cash_usd": "100000.00",
            "cash_usd": f"{cash:.2f}",
            "spot_market_value_usd": f"{market_value_total:.2f}",
            "total_equity_usd": f"{total_equity:.2f}",
            "spot_weight_pct": f"{spot_weight_pct:.2f}",
            "kill_switch_active": self.kill_switch_active,
            "holdings": holdings,
        }


PIT_CRYPTO_EVENTS: list[dict[str, Any]] = [
    {
        "event_id": "PIT-BTC-001",
        "symbol": "BTC-USD",
        "source": "Institutional Custody Flow",
        "headline": "Spot ETF net inflows +$412M across regulated custodians",
        "available_at": "2026-11-28T14:00:00Z",
        "bias": "constructive",
    },
    {
        "event_id": "PIT-ETH-002",
        "symbol": "ETH-USD",
        "source": "Validator Queue Telemetry",
        "headline": "Staked ETH exit queue drops below 4 hours; L2 settlement fees steady",
        "available_at": "2026-11-29T18:30:00Z",
        "bias": "constructive",
    },
    {
        "event_id": "PIT-SOL-003",
        "symbol": "SOL-USD",
        "source": "DEX Spot Microstructure",
        "headline": "Spot-to-perp volume ratio rises to 1.42x on major spot venues",
        "available_at": "2026-12-01T09:15:00Z",
        "bias": "constructive",
    },
    {
        "event_id": "PIT-SUI-004",
        "symbol": "SUI-USD",
        "source": "Token Unlock Schedule",
        "headline": "Scheduled foundation unlock watch; elevated VPIN toxicity alert",
        "available_at": "2026-12-03T00:00:00Z",
        "bias": "caution",
    },
]


def list_pit_events(*, as_of: str) -> list[dict[str, Any]]:
    cutoff = datetime.fromisoformat(as_of.replace("Z", "+00:00"))
    visible = []
    for ev in PIT_CRYPTO_EVENTS:
        avail = datetime.fromisoformat(ev["available_at"].replace("Z", "+00:00"))
        if avail <= cutoff:
            visible.append(ev)
    return visible


CRYPTO_SPOT_ASSETS: list[dict[str, Any]] = [
    {
        "symbol": "BTC-USD",
        "name": "Bitcoin",
        "spot_price": 96420.50,
        "change_24h_pct": 2.84,
        "change_7d_pct": 6.42,
        "change_30d_pct": 14.90,
        "volume_24h_usd": 38400000000,
        "spread_bps": 1.2,
        "realized_vol_pct": 42.5,
        "trend": "bullish",
        "vpin": 0.25,
        "ofi": [0.30, 0.90, 0.45, 1.10],
        "equity": [1.0, 1.008, 1.014, 1.021, 1.0185],
        "bench": [1.0, 1.004, 1.007, 1.009, 1.010],
        "series": {
            "24H": [93750, 94210, 94890, 94520, 95380, 95910, 96420.5],
            "7D": [90600, 91450, 92300, 91800, 93600, 95120, 96420.5],
            "30D": [83900, 85800, 88100, 87400, 90800, 93900, 96420.5],
            "90D": [68500, 73200, 78900, 82400, 87600, 92100, 96420.5],
        },
    },
    {
        "symbol": "ETH-USD",
        "name": "Ethereum",
        "spot_price": 3485.20,
        "change_24h_pct": 1.62,
        "change_7d_pct": 4.18,
        "change_30d_pct": 11.40,
        "volume_24h_usd": 19200000000,
        "spread_bps": 1.8,
        "realized_vol_pct": 51.2,
        "trend": "bullish",
        "vpin": 0.34,
        "ofi": [0.15, 0.55, -0.20, 0.65],
        "equity": [1.0, 0.996, 1.004, 1.011, 1.015],
        "bench": [1.0, 0.995, 0.999, 1.003, 1.004],
        "series": {
            "24H": [3428, 3440, 3415, 3452, 3468, 3474, 3485.2],
            "7D": [3345, 3360, 3392, 3375, 3418, 3460, 3485.2],
            "30D": [3128, 3190, 3260, 3225, 3340, 3410, 3485.2],
            "90D": [2540, 2710, 2890, 3040, 3180, 3350, 3485.2],
        },
    },
    {
        "symbol": "SOL-USD",
        "name": "Solana",
        "spot_price": 218.40,
        "change_24h_pct": 4.15,
        "change_7d_pct": 9.75,
        "change_30d_pct": 22.80,
        "volume_24h_usd": 6850000000,
        "spread_bps": 2.9,
        "realized_vol_pct": 68.4,
        "trend": "bullish",
        "vpin": 0.31,
        "ofi": [0.65, 1.25, 0.80, 1.40],
        "equity": [1.0, 1.012, 1.019, 1.028, 1.034],
        "bench": [1.0, 1.006, 1.011, 1.015, 1.020],
        "series": {
            "24H": [209.7, 211.2, 213.4, 212.8, 215.1, 216.9, 218.4],
            "7D": [199.0, 202.5, 206.1, 204.3, 210.4, 214.8, 218.4],
            "30D": [177.8, 184.0, 191.5, 189.2, 201.0, 211.2, 218.4],
            "90D": [138.0, 152.0, 166.5, 179.0, 193.0, 206.0, 218.4],
        },
    },
    {
        "symbol": "AVAX-USD",
        "name": "Avalanche",
        "spot_price": 42.15,
        "change_24h_pct": -0.85,
        "change_7d_pct": 1.12,
        "change_30d_pct": 5.40,
        "volume_24h_usd": 790000000,
        "spread_bps": 4.5,
        "realized_vol_pct": 64.0,
        "trend": "consolidating",
        "vpin": 0.42,
        "ofi": [-0.35, 0.25, -0.15, 0.10],
        "equity": [1.0, 0.998, 1.001, 1.004, 1.006],
        "bench": [1.0, 0.997, 0.996, 0.999, 1.000],
        "series": {
            "24H": [42.51, 42.65, 42.30, 42.40, 42.05, 42.22, 42.15],
            "7D": [41.68, 41.90, 42.40, 42.10, 42.55, 42.30, 42.15],
            "30D": [39.99, 40.50, 41.10, 40.80, 41.60, 42.40, 42.15],
            "90D": [29.40, 32.10, 35.80, 37.90, 39.60, 41.20, 42.15],
        },
    },
    {
        "symbol": "LINK-USD",
        "name": "Chainlink",
        "spot_price": 24.60,
        "change_24h_pct": 3.10,
        "change_7d_pct": 7.85,
        "change_30d_pct": 16.20,
        "volume_24h_usd": 1180000000,
        "spread_bps": 3.4,
        "realized_vol_pct": 58.7,
        "trend": "bullish",
        "vpin": 0.28,
        "ofi": [0.40, 0.75, 0.50, 0.95],
        "equity": [1.0, 1.006, 1.013, 1.018, 1.024],
        "bench": [1.0, 1.003, 1.006, 1.010, 1.012],
        "series": {
            "24H": [23.86, 23.95, 24.10, 24.02, 24.28, 24.44, 24.6],
            "7D": [22.81, 23.10, 23.45, 23.30, 23.85, 24.22, 24.6],
            "30D": [21.17, 21.60, 22.15, 22.00, 23.05, 23.90, 24.6],
            "90D": [14.20, 16.40, 18.10, 19.80, 21.40, 23.10, 24.6],
        },
    },
    {
        "symbol": "SUI-USD",
        "name": "Sui",
        "spot_price": 3.84,
        "change_24h_pct": -2.45,
        "change_7d_pct": -1.80,
        "change_30d_pct": 8.90,
        "volume_24h_usd": 1420000000,
        "spread_bps": 5.8,
        "realized_vol_pct": 79.5,
        "trend": "elevated_risk",
        "vpin": 0.64,
        "ofi": [-1.40, -2.10, 0.55, -0.95],
        "equity": [1.0, 0.994, 0.999, 1.003, 1.007],
        "bench": [1.0, 0.991, 0.988, 0.992, 0.990],
        "series": {
            "24H": [3.94, 3.91, 3.88, 3.92, 3.87, 3.85, 3.84],
            "7D": [3.91, 3.95, 3.89, 3.86, 3.90, 3.86, 3.84],
            "30D": [3.53, 3.62, 3.74, 3.81, 3.88, 3.89, 3.84],
            "90D": [1.95, 2.35, 2.80, 3.15, 3.48, 3.72, 3.84],
        },
    },
]


def list_crypto_spot_assets(*, trend: str | None = None, query: str | None = None) -> list[dict[str, Any]]:
    items = CRYPTO_SPOT_ASSETS
    if trend and trend != "all":
        items = [a for a in items if a["trend"] == trend]
    if query:
        q = query.strip().lower()
        items = [a for a in items if q in a["symbol"].lower() or q in a["name"].lower()]
    return items
