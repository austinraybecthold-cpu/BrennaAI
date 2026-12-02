from decimal import Decimal, localcontext
from typing import Literal

from .contracts import Candle, D

Strategy = Literal["trend", "mean_reversion", "breakout", "buy_hold"]


def run(
    candles: list[Candle],
    strategy: Strategy = "trend",
    lookback: int = 20,
    initial: Decimal = D("10000"),
    fee_bps: Decimal = D("10"),
    spread_bps: Decimal = D("5"),
    slippage_bps: Decimal = D("5"),
) -> dict[str, object]:
    if lookback < 2 or len(candles) < lookback + 2 or initial <= 0:
        raise ValueError("Insufficient bars or invalid configuration")
    if min(fee_bps, spread_bps, slippage_bps) < 0:
        raise ValueError("Negative cost")
    if any(a.ts >= b.ts for a, b in zip(candles, candles[1:], strict=False)):
        raise ValueError("Bars must be unique and chronological")
    if len({c.symbol for c in candles}) != 1:
        raise ValueError("Single asset per run")
    if strategy not in ("trend", "mean_reversion", "breakout", "buy_hold"):
        raise ValueError("Unsupported strategy")
    cash, units, costs, peak, drawdown = initial, D(0), D(0), initial, D(0)
    equity: list[Decimal] = [initial]
    trades: list[dict[str, str]] = []
    exposed = 0
    for i in range(lookback, len(candles)):
        bar = candles[i]
        history = [c for c in candles[:i] if c.available_at <= bar.ts][-lookback:]
        if len(history) != lookback:
            raise ValueError("Missing point-in-time history")
        last = history[-1].close
        mean = sum((c.close for c in history), D(0)) / D(lookback)
        target = (
            strategy == "buy_hold"
            or (strategy == "trend" and last > mean)
            or (strategy == "mean_reversion" and last < mean * D("0.98"))
            or (strategy == "breakout" and last >= max(c.high for c in history[:-1]))
        )
        direction = 1 if target and not units else (-1 if not target and units else 0)
        if direction:
            impact = (spread_bps / D(2) + slippage_bps) / D(10000)
            execution = bar.open * (D(1) + impact * D(direction))
            fee_rate = fee_bps / D(10000)
            qty = cash / (execution * (D(1) + fee_rate)) if direction == 1 else units
            fee = qty * execution * fee_rate
            costs += fee + abs(execution - bar.open) * qty
            cash += -qty * execution - fee if direction == 1 else qty * execution - fee
            units += qty * D(direction)
            trades.append(
                {
                    "ts": bar.ts.isoformat(),
                    "side": "BUY" if direction == 1 else "SELL",
                    "qty": str(qty),
                    "price": str(execution),
                    "fee": str(fee),
                }
            )
        marked = cash + units * bar.close
        peak = max(peak, marked)
        drawdown = max(drawdown, (peak - marked) / peak)
        equity.append(marked)
        exposed += int(units > 0)
    returns = [(b / a) - D(1) for a, b in zip(equity, equity[1:], strict=False)]
    avg = sum(returns, D(0)) / D(len(returns))
    variance = sum(((r - avg) ** 2 for r in returns), D(0)) / D(len(returns))
    seconds = D(str((candles[-1].ts - candles[lookback].ts).total_seconds()))
    periods = D(len(returns)) * D(31557600) / seconds if seconds else D(0)
    with localcontext() as ctx:
        ctx.prec = 28
        sharpe = avg / variance.sqrt() * periods.sqrt() if variance > 0 else None
        downside = sum((min(r, D(0)) ** 2 for r in returns), D(0)) / D(len(returns))
        sortino = avg / downside.sqrt() * periods.sqrt() if downside > 0 else None
        cagr = (
            ((equity[-1] / initial).ln() * D(31557600) / seconds).exp() - D(1)
            if seconds and equity[-1] > 0
            else None
        )
    return {
        "strategy": strategy,
        "initial": str(initial),
        "final_equity": str(equity[-1]),
        "net_return": str(equity[-1] / initial - D(1)),
        "max_drawdown": str(drawdown),
        "costs": str(costs),
        "sharpe": str(sharpe) if sharpe is not None else None,
        "sortino": str(sortino) if sortino is not None else None,
        "cagr": str(cagr) if cagr is not None else None,
        "calmar": str(cagr / drawdown) if cagr is not None and drawdown else None,
        "exposure_fraction": str(D(exposed) / D(len(returns))),
        "trades": trades,
        "equity": [str(e) for e in equity],
        "unrealized_end_position": str(units),
        "method": "prior available bars, next open fills, fixed bps cost scenario",
    }


def walk_forward(n: int, train: int, test: int, embargo: int = 1) -> list[tuple[range, range]]:
    if min(train, test) < 1 or embargo < 1:
        raise ValueError("Invalid split")
    return [
        (range(0, end), range(end + embargo, min(end + embargo + test, n)))
        for end in range(train, n - embargo, test)
    ]


def model_gate(
    baseline: Decimal, candidate: Decimal, holdout_rows: int, minimum_rows: int = 100
) -> bool:
    return holdout_rows >= minimum_rows and candidate > baseline
