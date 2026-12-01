from decimal import Decimal as D, ROUND_DOWN, localcontext

import unittest
from pydantic import ValidationError

from backend.app.business_os.decision_lab.calculators import (
    FollowupROIInput, HireVsAutomateInput, PriceCapacityInput, SensitivityInput,
    calculate_followup_roi, calculate_hire_vs_automate, calculate_price_capacity,
    run_sensitivity_grid,
)


class DomainTests(unittest.TestCase):
    def test_hire_vs_automate_is_independent_of_ambient_decimal_context(self) -> None:
        data = HireVsAutomateInput(
            horizon_months=12, hire_setup_cost=D("1000.005"), hire_monthly_cost=D("3000"),
            automation_setup_cost=D("5000"), automation_monthly_cost=D("500"),
        )
        expected = calculate_hire_vs_automate(data)
        assert expected.hire_total == D("37000.01")
        assert expected.automation_savings == D("26000.01")
        assert expected.lower_cost_option == "automate"
        with localcontext() as context:
            context.prec = 4
            context.rounding = ROUND_DOWN
            assert calculate_hire_vs_automate(data) == expected


    def test_capacity_and_grid_use_absolute_axis_values_in_order(self) -> None:
        data = PriceCapacityInput(
            unit_price=D("10"), unit_variable_cost=D("3"), monthly_fixed_cost=D("50"),
            monthly_capacity=10, monthly_demand=15,
        )
        base = calculate_price_capacity(data)
        assert base == calculate_price_capacity(data)
        assert base.operating_profit == D("20.00")
        assert base.unmet_demand_units == 5
        grid = SensitivityInput(
            base=data, x_field="unit_price", x_values=(D("10"), D("12")),
            y_field="monthly_capacity", y_values=(10, 20),
        )
        result = run_sensitivity_grid(grid)
        assert result == run_sensitivity_grid(grid)
        assert [cell.result.model_dump()["operating_profit"] for cell in result.cells] == [
            D("20.00"), D("55.00"), D("40.00"), D("85.00")
        ]
        invalid = grid.model_copy(update={"y_values": (-1,)})
        with self.assertRaises(ValidationError):
            run_sensitivity_grid(invalid)


    def test_followup_roi_and_zero_cost(self) -> None:
        params = dict(
            eligible_leads=100, baseline_conversion_rate=D("0.10"),
            followup_conversion_rate=D("0.15"), contribution_per_conversion=D("50"),
        )
        data = FollowupROIInput(**params, campaign_cost=D("100"))
        result = calculate_followup_roi(data)
        assert result == calculate_followup_roi(data)
        assert result.incremental_conversions == D("5.000000")
        assert result.net_benefit == D("150.00")
        assert result.roi == D("1.500000")
        assert calculate_followup_roi(FollowupROIInput(**params, campaign_cost=D("0"))).roi is None
