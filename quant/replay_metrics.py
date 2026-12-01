"""Pure replay metrics for equally spaced periods, using equity-relative fractions."""
from decimal import Context, Decimal, ROUND_HALF_UP, localcontext
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

_ZERO = Decimal("0")
_ONE = Decimal("1")
_SIX = Decimal("0.000001")
_CONTEXT = Context(prec=60, rounding=ROUND_HALF_UP)
Rate = Annotated[Decimal, Field(ge=-1, le=10, decimal_places=12)]
Turnover = Annotated[Decimal, Field(ge=0, le=1000, decimal_places=12)]
Bps = Annotated[Decimal, Field(ge=0, le=10000, decimal_places=6)]


class ReplayModel(BaseModel):
    model_config = ConfigDict(strict=True, frozen=True, extra="forbid", allow_inf_nan=False)


class ReplayPeriod(ReplayModel):
    gross_return: Rate
    turnover: Turnover
    baseline_return: Rate


class ClosedTrade(ReplayModel):
    gross_return: Rate
    turnover: Turnover


class ReplayInput(ReplayModel):
    periods: tuple[ReplayPeriod, ...]
    closed_trades: tuple[ClosedTrade, ...] = ()
    fee_bps: Bps
    slippage_bps: Bps
    periods_per_year: Annotated[int, Field(ge=1, le=1_000_000)]
    risk_free_return_per_period: Rate = _ZERO


class ReplayMetrics(ReplayModel):
    net_return: Decimal
    baseline_return: Decimal
    max_drawdown: Decimal
    annualized_sharpe: Decimal | None
    annualized_sortino: Decimal | None
    win_rate: Decimal
    turnover: Decimal
    closed_trade_count: int
    beats_baseline: bool


def _net(gross_return: Decimal, turnover: Decimal, cost_rate: Decimal) -> Decimal:
    net = gross_return - turnover * cost_rate
    if net < -_ONE:
        raise ValueError("Net return below -100% requires an insolvency model")
    return net


def _round(value: Decimal) -> Decimal:
    with localcontext() as context:
        context.prec = max(context.prec, value.adjusted() + 9)
        return value.quantize(_SIX)


def _ratios(
    returns: tuple[Decimal, ...], risk_free: Decimal, periods_per_year: int
) -> tuple[Decimal | None, Decimal | None]:
    if not returns:
        return None, None
    excess = tuple(value - risk_free for value in returns)
    count = len(excess)
    mean = sum(excess, _ZERO) / count
    annualization = Decimal(periods_per_year).sqrt()
    downside_variance = sum((min(_ZERO, value) ** 2 for value in excess), _ZERO) / count
    sortino = _round(mean * annualization / downside_variance.sqrt()) if downside_variance else None
    if count < 2:
        return None, sortino
    variance = sum(((value - mean) ** 2 for value in excess), _ZERO) / (count - 1)
    sharpe = _round(mean * annualization / variance.sqrt()) if variance else None
    return sharpe, sortino


def calculate_replay_metrics(data: ReplayInput) -> ReplayMetrics:
    """Costs apply per unit of one-way turnover. Trade records only affect win rate."""
    with localcontext(_CONTEXT):
        cost_rate = (data.fee_bps + data.slippage_bps) / Decimal("10000")
        returns = tuple(_net(p.gross_return, p.turnover, cost_rate) for p in data.periods)
        equity = baseline = peak = _ONE
        drawdown = _ZERO
        for period, net in zip(data.periods, returns, strict=True):
            equity *= _ONE + net
            baseline *= _ONE + period.baseline_return
            peak = max(peak, equity)
            drawdown = max(drawdown, (peak - equity) / peak)
        sharpe, sortino = _ratios(returns, data.risk_free_return_per_period, data.periods_per_year)
        count = len(data.closed_trades)
        wins = sum(_net(t.gross_return, t.turnover, cost_rate) > 0 for t in data.closed_trades)
        return ReplayMetrics(
            net_return=_round(equity - _ONE),
            baseline_return=_round(baseline - _ONE),
            max_drawdown=_round(drawdown),
            annualized_sharpe=sharpe,
            annualized_sortino=sortino,
            win_rate=_round(Decimal(wins) / count if count else _ZERO),
            turnover=_round(sum((p.turnover for p in data.periods), _ZERO)),
            closed_trade_count=count,
            beats_baseline=equity > baseline,
        )
