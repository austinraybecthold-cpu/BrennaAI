from datetime import datetime
from decimal import Decimal

from .contracts import Book, D, PaperOrder, Portfolio, RiskPolicy

REQUIRED_FEEDS = {"coinbase", "polymarket", "deribit", "ethereum"}


def evaluate(
    order: PaperOrder,
    portfolio: Portfolio,
    book: Book,
    policy: RiskPolicy,
    as_of: datetime,
    heartbeats: dict[str, datetime],
    killed: bool,
) -> list[str]:
    failures: list[str] = []
    if killed:
        failures.append("kill_switch")
    for feed in sorted(REQUIRED_FEEDS):
        stamp = heartbeats.get(feed)
        age = (as_of - stamp).total_seconds() if stamp else None
        limit = policy.spot_max_age_seconds if feed == "coinbase" else policy.macro_max_age_seconds
        if age is None or age < 0 or age > limit:
            failures.append(f"stale_feed:{feed}")
    if order.symbol != book.symbol:
        failures.append("book_symbol")
    if not 0 <= (as_of - book.ts).total_seconds() <= policy.spot_max_age_seconds:
        failures.append("stale_book")
    mid = (book.bid + book.ask) / D(2)
    if (book.ask - book.bid) / mid * D(10000) > policy.max_spread_bps:
        failures.append("wide_spread")
    if (
        portfolio.start_of_day_equity - portfolio.equity
    ) / portfolio.start_of_day_equity >= policy.max_daily_loss_fraction:
        failures.append("daily_loss")
    current = portfolio.positions.get(order.symbol, D(0))
    projected = current + (order.qty if order.side == "BUY" else -order.qty)
    if projected < 0:
        failures.append("short_sale")
    missing = set(portfolio.positions) - set(portfolio.marks)
    if missing:
        failures.append("missing_marks")
    gross = sum(
        (
            abs(qty) * portfolio.marks.get(symbol, D(0))
            for symbol, qty in portfolio.positions.items()
            if symbol != order.symbol
        ),
        D(0),
    )
    conservative_mark = max(mid, order.limit_price)
    gross += abs(projected) * conservative_mark
    if projected * conservative_mark > portfolio.equity * policy.max_position_fraction:
        failures.append("position_cap")
    if gross > portfolio.equity * policy.max_gross_fraction:
        failures.append("gross_cap")
    if order.side == "BUY" and order.qty * order.limit_price * D("1.01") > portfolio.cash:
        failures.append("insufficient_cash")
    return failures


def slices(qty: Decimal, count: int, seed: int) -> list[tuple[Decimal, int]]:
    """Deterministic simulation jitter only; never a claim to prevent market impact."""
    import random

    if qty <= 0 or count < 1 or count > 1000:
        raise ValueError("Invalid slice plan")
    rng = random.Random(seed)
    piece = qty / D(count)
    quantities = [piece] * (count - 1)
    quantities.append(qty - sum(quantities, D(0)))
    return [(q, rng.randint(3000, 15000)) for q in quantities]
