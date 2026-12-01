from decimal import Decimal as D

import unittest

from quant.replay_metrics import ClosedTrade, ReplayInput, ReplayPeriod, calculate_replay_metrics


class DomainTests(unittest.TestCase):
    def test_zero_trade_and_flat_equity(self) -> None:
        for periods in ((), (ReplayPeriod(gross_return=D(0), turnover=D(0), baseline_return=D(0)),)):
            result = calculate_replay_metrics(
                ReplayInput(periods=periods, fee_bps=D(5), slippage_bps=D(2), periods_per_year=252)
            )
            assert result.net_return == result.max_drawdown == result.win_rate == result.turnover == D(0)
            assert result.annualized_sharpe is result.annualized_sortino is None
            assert result.closed_trade_count == 0
            assert not result.beats_baseline


    def test_losing_replay_draws_down_from_initial_equity(self) -> None:
        data = ReplayInput(
            periods=(
                ReplayPeriod(gross_return=D("-.10"), turnover=D(1), baseline_return=D(0)),
                ReplayPeriod(gross_return=D("-.20"), turnover=D(1), baseline_return=D(0)),
            ),
            closed_trades=(ClosedTrade(gross_return=D("-.28"), turnover=D(2)),),
            fee_bps=D(0), slippage_bps=D(0), periods_per_year=4,
        )
        result = calculate_replay_metrics(data)
        assert result == calculate_replay_metrics(data)
        assert result.net_return == D("-.280000")
        assert result.max_drawdown == D(".280000")
        assert result.annualized_sharpe == D("-4.242641")
        assert result.annualized_sortino == D("-1.897367")
        assert result.win_rate == D(0)
        assert not result.beats_baseline


    def test_fees_and_slippage_erase_a_gross_win(self) -> None:
        data = ReplayInput(
            periods=(ReplayPeriod(gross_return=D(".001"), turnover=D(2), baseline_return=D(0)),),
            closed_trades=(ClosedTrade(gross_return=D(".001"), turnover=D(2)),),
            fee_bps=D(7), slippage_bps=D(3), periods_per_year=252,
        )
        result = calculate_replay_metrics(data)
        assert result.net_return == D("-.001000")
        assert result.turnover == D("2.000000")
        assert result.win_rate == D(0)
        assert not result.beats_baseline
        free = data.model_copy(update={"fee_bps": D(0), "slippage_bps": D(0)})
        assert calculate_replay_metrics(free).beats_baseline
        assert calculate_replay_metrics(free).win_rate == D(1)


    def test_rejects_loss_beyond_equity(self) -> None:
        data = ReplayInput(
            periods=(ReplayPeriod(gross_return=D("-.9"), turnover=D(2), baseline_return=D(0)),),
            fee_bps=D(1000), slippage_bps=D(0), periods_per_year=252,
        )
        with self.assertRaisesRegex(ValueError, "insolvency"):
            calculate_replay_metrics(data)
