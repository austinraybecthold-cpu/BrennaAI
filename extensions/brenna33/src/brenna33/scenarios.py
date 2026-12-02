from dataclasses import dataclass
from decimal import Decimal
from itertools import product
from typing import Any

from .common import D, DomainError, decimal


@dataclass(frozen=True)
class Scenario:
    name: str
    price_return: Decimal
    spread_bps: Decimal = D(0)
    slippage_bps: Decimal = D(0)
    delay_seconds: int = 0
    feed_failure: bool = False

    def __post_init__(self) -> None:
        if (
            decimal(self.price_return) < -1
            or min(decimal(self.spread_bps), decimal(self.slippage_bps)) < 0
            or self.delay_seconds < 0
        ):
            raise DomainError("Invalid scenario")


def simulate(
    notional: Decimal, scenario: Scenario, fee_bps: Decimal = D(10), max_delay_seconds: int = 15
) -> dict[str, Any]:
    size = decimal(notional)
    fee = decimal(fee_bps)
    if size <= 0 or fee < 0 or max_delay_seconds < 0:
        raise DomainError("Invalid simulation inputs")
    cost = size * (fee + scenario.spread_bps + scenario.slippage_bps) / D(10000)
    blocked = scenario.feed_failure or scenario.delay_seconds > max_delay_seconds
    return {
        "scenario": scenario.name,
        "notional": str(size),
        "entry_blocked": blocked,
        "hypothetical_net_change": None if blocked else str(size * scenario.price_return - cost),
        "modeled_cost": str(cost),
        "historical_event": False,
        "assumptions": "Single hypothetical fully filled spot position; no path, queue, or market-impact dynamics modeled",
    }


def reverse_stress(
    notional: Decimal,
    loss_threshold: Decimal,
    returns: list[Decimal],
    spreads: list[Decimal],
    slippages: list[Decimal],
) -> dict[str, Any]:
    size, threshold = decimal(notional), decimal(loss_threshold)
    if size <= 0 or threshold <= 0 or not returns or not spreads or not slippages:
        raise DomainError("Positive size/loss threshold and nonempty grids required")
    if len(returns) * len(spreads) * len(slippages) > 10000:
        raise DomainError("Scenario search budget exceeded")
    failures = []
    for r, s, slip in product(returns, spreads, slippages):
        scenario = Scenario("reverse-grid", decimal(r), decimal(s), decimal(slip))
        result = simulate(size, scenario)
        loss = -decimal(result["hypothetical_net_change"])
        if loss >= threshold:
            # This is distance in the declared grid scaling, not event probability.
            distance = (
                abs(scenario.price_return)
                + scenario.spread_bps / D(10000)
                + scenario.slippage_bps / D(10000)
            )
            failures.append(
                {
                    "return": str(r),
                    "spread_bps": str(s),
                    "slippage_bps": str(slip),
                    "loss": str(loss),
                    "grid_distance": str(distance),
                }
            )
    failures.sort(key=lambda x: decimal(x["grid_distance"]))
    return {
        "evaluated": len(returns) * len(spreads) * len(slippages),
        "failure_cases": failures,
        "nearest_tested_failure": failures[0] if failures else None,
        "global_minimum_proven": False,
        "event_probability": None,
    }


def capacity(
    levels: list[tuple[Decimal, Decimal]],
    requested_qty: Decimal,
    side: str,
    reference_price: Decimal,
) -> dict[str, Any]:
    qty, reference = decimal(requested_qty), decimal(reference_price)
    if qty <= 0 or reference <= 0 or side not in ("BUY", "SELL"):
        raise DomainError("Invalid execution request")
    clean = [(decimal(p), decimal(q)) for p, q in levels]
    if any(p <= 0 or q < 0 for p, q in clean):
        raise DomainError("Invalid book levels")
    ordered = sorted(clean, reverse=side == "SELL")
    remaining = qty
    cost = D(0)
    for price, available in ordered:
        taken = min(remaining, available)
        cost += taken * price
        remaining -= taken
        if remaining == 0:
            break
    filled = qty - remaining
    average = cost / filled if filled else None
    adverse = (
        ((average / reference - D(1)) if side == "BUY" else (D(1) - average / reference)) * D(10000)
        if average
        else None
    )
    return {
        "requested_qty": str(qty),
        "filled_qty": str(filled),
        "unfilled_qty": str(remaining),
        "average_price": str(average) if average else None,
        "adverse_bps": str(adverse) if adverse is not None else None,
        "fully_supported_by_snapshot": remaining == 0,
        "liquidity_persistence_guaranteed": False,
    }


def reconcile(expected: list[dict[str, Any]], observed: list[dict[str, Any]]) -> dict[str, Any]:
    def index(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
        result = {str(r["id"]): r for r in rows}
        if len(result) != len(rows):
            raise DomainError("Duplicate execution ID")
        return result

    a, b = index(expected), index(observed)
    diff: list[dict[str, Any]] = []
    for key in sorted(a.keys() | b.keys()):
        if key not in a or key not in b:
            diff.append(
                {"id": key, "status": "missing_expected" if key not in a else "missing_observed"}
            )
            continue
        x, y = a[key], b[key]
        diff.append(
            {
                "id": key,
                "status": "matched",
                "price_difference": str(decimal(y["price"]) - decimal(x["price"])),
                "qty_difference": str(decimal(y["qty"]) - decimal(x["qty"])),
                "fee_difference": str(decimal(y["fee"]) - decimal(x["fee"])),
                "timing_difference_ms": int(y["time_ms"]) - int(x["time_ms"]),
            }
        )
    return {"comparisons": diff, "causal_attribution_established": False}


def exposure(
    nodes: dict[str, Decimal],
    edges: list[tuple[str, str, Decimal]],
    shocks: dict[str, Decimal],
    rounds: int = 3,
) -> dict[str, Any]:
    if not 1 <= rounds <= 20 or not nodes:
        raise DomainError("Invalid exposure graph")
    balances = {k: decimal(v) for k, v in nodes.items()}
    if any(v < 0 for v in balances.values()):
        raise DomainError("Negative modeled exposure")
    severity = {k: D(0) for k in nodes}
    for k, v in shocks.items():
        if k not in nodes or not 0 <= decimal(v) <= 1:
            raise DomainError("Invalid shock")
        severity[k] = decimal(v)
    for source, target, weight in edges:
        if source not in nodes or target not in nodes or not 0 <= decimal(weight) <= 1:
            raise DomainError("Invalid dependency edge")
    for _ in range(rounds):
        updated = dict(severity)
        for source, target, weight in edges:
            updated[target] = max(updated[target], severity[source] * decimal(weight))
        severity = updated
    return {
        "modeled_impairment": {k: str(balances[k] * severity[k]) for k in nodes},
        "propagation": "Bounded max-path dependency scenario; weights are assumptions, not observed loss probabilities",
        "sum_is_portfolio_loss": False,
    }
