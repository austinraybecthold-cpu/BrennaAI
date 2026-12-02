import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from redis.asyncio import Redis
from sqlalchemy import text

from quant.engine.contracts import Book, D, PaperOrder, Portfolio, RiskPolicy
from quant.engine.receipts import seal
from quant.engine.risk import REQUIRED_FEEDS, evaluate

from .config import settings
from .db import rows, transaction


async def submit(tenant: UUID, order: PaperOrder) -> dict[str, Any]:
    now = datetime.now(UTC)
    async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
        # Redis failures abort the request; they never bypass risk controls.
        killed = await redis.get("risk:global_kill") != "armed"
        heartbeats: dict[str, datetime] = {}
        for feed in REQUIRED_FEEDS:
            stamp = await redis.get(f"heartbeat:{feed}")
            if stamp:
                heartbeats[feed] = datetime.fromisoformat(stamp)
    async with transaction(tenant) as db:
        await db.execute(
            text("INSERT INTO paper_accounts(tenant_id) VALUES(:id) ON CONFLICT DO NOTHING"),
            {"id": tenant},
        )
        account = (
            await rows(
                db, "SELECT * FROM paper_accounts WHERE tenant_id=:id FOR UPDATE", {"id": tenant}
            )
        )[0]
        previous = await rows(
            db,
            "SELECT * FROM paper_orders WHERE tenant_id=:id AND idempotency_key=:key",
            {"id": tenant, "key": order.idempotency_key},
        )
        request_hash = seal(order.model_dump(mode="json"))
        if previous:
            if previous[0]["request_hash"] != request_hash:
                raise HTTPException(409, "Idempotency key already used for a different order")
            return previous[0]
        data = await rows(db, "SELECT * FROM books")
        book_map = {b["symbol"]: b for b in data}
        raw = book_map.get(order.symbol)
        if raw is None:
            raise HTTPException(409, "No market book; order cannot be evaluated")
        book = Book(
            symbol=raw["symbol"],
            ts=raw["ts_utc"],
            bid=raw["bid"],
            ask=raw["ask"],
            bid_size=raw["bid_size"],
            ask_size=raw["ask_size"],
        )
        positions = {s: D(q) for s, q in account["positions"].items()}
        marks = {s: (b["bid"] + b["ask"]) / D(2) for s, b in book_map.items()}
        equity = account["cash"] + sum((q * marks.get(s, D(0)) for s, q in positions.items()), D(0))
        start_equity = account["start_of_day_equity"]
        if account["equity_day"] != now.date():
            start_equity = equity
            await db.execute(
                text(
                    "UPDATE paper_accounts SET start_of_day_equity=:e,equity_day=:day WHERE tenant_id=:id"
                ),
                {"e": equity, "day": now.date(), "id": tenant},
            )
        portfolio = Portfolio(
            cash=account["cash"],
            equity=equity,
            start_of_day_equity=start_equity,
            positions=positions,
            marks=marks,
        )
        failures = evaluate(order, portfolio, book, RiskPolicy(), now, heartbeats, killed)
        # Secondary position books must also be fresh.
        for symbol in positions:
            b = book_map.get(symbol)
            if b is None or not 0 <= (now - b["ts_utc"]).total_seconds() <= 15:
                failures.append("stale_position_mark:" + symbol)
        filled, price, fee = D(0), None, D(0)
        status = "REJECTED" if failures else "UNFILLED"
        marketable = (
            order.limit_price >= book.ask if order.side == "BUY" else order.limit_price <= book.bid
        )
        if not failures and marketable:
            # One-shot IOC simulation. Residual is canceled, not left as a hidden pending order.
            filled = min(order.qty, book.ask_size if order.side == "BUY" else book.bid_size)
            price = book.ask if order.side == "BUY" else book.bid
            fee = filled * price * D("0.001")
            signed = filled if order.side == "BUY" else -filled
            cash = account["cash"] - signed * price - fee
            positions[order.symbol] = positions.get(order.symbol, D(0)) + signed
            if cash < 0:
                raise HTTPException(409, "Insufficient cash including fees")
            await db.execute(
                text(
                    "UPDATE paper_accounts SET cash=:c,positions=CAST(:p AS jsonb) WHERE tenant_id=:id"
                ),
                {
                    "c": cash,
                    "p": json.dumps({s: str(q) for s, q in positions.items()}),
                    "id": tenant,
                },
            )
            status = "FILLED" if filled == order.qty else "PARTIAL_CANCELED"
        result = await rows(
            db,
            "INSERT INTO paper_orders(tenant_id,idempotency_key,request_hash,symbol,side,qty,limit_price,fill_qty,fill_price,fee,risk_status,reject_reason) VALUES(:id,:key,:hash,:symbol,:side,:qty,:limit_price,:fill,:price,:fee,:status,CAST(:fail AS jsonb)) RETURNING *",
            {
                "id": tenant,
                "key": order.idempotency_key,
                "hash": request_hash,
                "symbol": order.symbol,
                "side": order.side,
                "qty": order.qty,
                "limit_price": order.limit_price,
                "fill": filled,
                "price": price,
                "fee": fee,
                "status": status,
                "fail": json.dumps(failures),
            },
        )
        return result[0]
