"""Deterministic OS2 projections. Rates are fractions; the horizon is in whole months."""
from decimal import Context, Decimal, ROUND_HALF_UP, localcontext
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

_CONTEXT = Context(prec=60, rounding=ROUND_HALF_UP)
_CENT = Decimal("0.01")
_SIX = Decimal("0.000001")
Nonnegative = Annotated[Decimal, Field(ge=0, max_digits=24, decimal_places=6)]
Fraction = Annotated[Decimal, Field(ge=0, le=1, decimal_places=6)]
Months = Annotated[int, Field(ge=1, le=120)]


class DomainModel(BaseModel):
    model_config = ConfigDict(strict=True, frozen=True, extra="forbid", allow_inf_nan=False)


class HireVsAutomateInput(DomainModel):
    horizon_months: Months
    hire_setup_cost: Nonnegative
    hire_monthly_cost: Nonnegative
    automation_setup_cost: Nonnegative
    automation_monthly_cost: Nonnegative


class HireVsAutomateResult(DomainModel):
    hire_total: Decimal
    automation_total: Decimal
    automation_savings: Decimal
    lower_cost_option: Literal["hire", "automate", "tie"]


class PriceCapacityInput(DomainModel):
    unit_price: Nonnegative
    unit_variable_cost: Nonnegative
    monthly_fixed_cost: Nonnegative
    monthly_capacity: Annotated[int, Field(ge=0, le=1_000_000_000)]
    monthly_demand: Annotated[int, Field(ge=0, le=1_000_000_000)]


class PriceCapacityResult(DomainModel):
    delivered_units: int
    unmet_demand_units: int
    revenue: Decimal
    contribution: Decimal
    operating_profit: Decimal


class FollowupROIInput(DomainModel):
    eligible_leads: Annotated[int, Field(ge=0, le=1_000_000_000)]
    baseline_conversion_rate: Fraction
    followup_conversion_rate: Fraction
    contribution_per_conversion: Nonnegative
    campaign_cost: Nonnegative


class FollowupROIResult(DomainModel):
    incremental_conversions: Decimal
    incremental_contribution: Decimal
    net_benefit: Decimal
    roi: Decimal | None


def calculate_hire_vs_automate(data: HireVsAutomateInput) -> HireVsAutomateResult:
    with localcontext(_CONTEXT):
        hire = data.hire_setup_cost + data.hire_monthly_cost * data.horizon_months
        auto = data.automation_setup_cost + data.automation_monthly_cost * data.horizon_months
        hire = hire.quantize(_CENT)
        auto = auto.quantize(_CENT)
        savings = hire - auto
        option: Literal["hire", "automate", "tie"] = "tie"
        if savings > 0:
            option = "automate"
        elif savings < 0:
            option = "hire"
        return HireVsAutomateResult(
            hire_total=hire,
            automation_total=auto,
            automation_savings=savings,
            lower_cost_option=option,
        )


def calculate_price_capacity(data: PriceCapacityInput) -> PriceCapacityResult:
    with localcontext(_CONTEXT):
        units = min(data.monthly_capacity, data.monthly_demand)
        revenue = data.unit_price * units
        contribution = revenue - data.unit_variable_cost * units
        return PriceCapacityResult(
            delivered_units=units,
            unmet_demand_units=data.monthly_demand - units,
            revenue=revenue.quantize(_CENT),
            contribution=contribution.quantize(_CENT),
            operating_profit=(contribution - data.monthly_fixed_cost).quantize(_CENT),
        )


def calculate_followup_roi(data: FollowupROIInput) -> FollowupROIResult:
    with localcontext(_CONTEXT):
        conversions = data.eligible_leads * (
            data.followup_conversion_rate - data.baseline_conversion_rate
        )
        contribution = conversions * data.contribution_per_conversion
        benefit = contribution - data.campaign_cost
        return FollowupROIResult(
            incremental_conversions=conversions.quantize(_SIX),
            incremental_contribution=contribution.quantize(_CENT),
            net_benefit=benefit.quantize(_CENT),
            roi=(benefit / data.campaign_cost).quantize(_SIX) if data.campaign_cost else None,
        )


type CalculatorInput = HireVsAutomateInput | PriceCapacityInput | FollowupROIInput
type CalculatorResult = HireVsAutomateResult | PriceCapacityResult | FollowupROIResult
type GridValue = Decimal | int


class SensitivityInput(DomainModel):
    base: CalculatorInput
    x_field: str
    x_values: Annotated[tuple[GridValue, ...], Field(min_length=1, max_length=25)]
    y_field: str
    y_values: Annotated[tuple[GridValue, ...], Field(min_length=1, max_length=25)]


class SensitivityCell(DomainModel):
    x: GridValue
    y: GridValue
    result: CalculatorResult


class SensitivityResult(DomainModel):
    x_field: str
    y_field: str
    cells: tuple[SensitivityCell, ...]


def _calculate(data: CalculatorInput) -> CalculatorResult:
    if isinstance(data, HireVsAutomateInput):
        return calculate_hire_vs_automate(data)
    if isinstance(data, PriceCapacityInput):
        return calculate_price_capacity(data)
    return calculate_followup_roi(data)


def run_sensitivity_grid(data: SensitivityInput) -> SensitivityResult:
    """Evaluate in input order, with x outermost. Revalidate every variant."""
    with localcontext(_CONTEXT):
        fields = type(data.base).model_fields
        if (
            data.x_field == data.y_field
            or data.x_field not in fields
            or data.y_field not in fields
        ):
            raise ValueError("Sensitivity axes must be distinct input fields")
        values = data.base.model_dump()
        cells = []
        for x in data.x_values:
            for y in data.y_values:
                variant = type(data.base).model_validate(
                    {**values, data.x_field: x, data.y_field: y}
                )
                cells.append(SensitivityCell(x=x, y=y, result=_calculate(variant)))
        return SensitivityResult(x_field=data.x_field, y_field=data.y_field, cells=tuple(cells))
