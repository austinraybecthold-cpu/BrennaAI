"""Read-only ingestion. Missing keys and incomplete data are reported, never fabricated."""

import asyncio
import json
import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

import httpx
from redis.asyncio import Redis
from sqlalchemy import text

from quant.engine.contracts import Book, Candle, D
from quant.engine.microstructure import skew_25d

from .config import settings
from .db import rows, transaction

log = logging.getLogger(__name__)
COINBASE = "https://api.coinbase.com/api/v3/brokerage/market"
DERIBIT = "https://www.deribit.com/api/v2/public"
GAMMA = "https://gamma-api.polymarket.com"
POLY_WS = "wss://ws-subscriptions-clob.polymarket.com/ws/market"
TOKENS = {
    "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT",
    "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC",
}
TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
ZERO = "0x" + "0" * 64


async def get(client: httpx.AsyncClient, url: str, params: dict[str, str] | None = None) -> Any:
    for attempt in range(5):
        response = await client.get(url, params=params)
        if response.status_code in (429, 500, 502, 503, 504):
            await asyncio.sleep(min(30, 2**attempt))
            continue
        response.raise_for_status()
        return json.loads(response.text, parse_float=Decimal)
    raise RuntimeError("Provider retry budget exhausted")


async def heartbeat(feed: str, timestamp: datetime | None = None) -> None:
    async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
        await redis.set(f"heartbeat:{feed}", (timestamp or datetime.now(UTC)).isoformat(), ex=600)


async def record(feed: str, key: str, observed: datetime, payload: Any) -> None:
    async with transaction() as db:
        await db.execute(
            text(
                "INSERT INTO feed_observations(feed,source_key,ts_utc,available_at,payload) VALUES(:f,:k,:ts,now(),CAST(:p AS jsonb)) ON CONFLICT(feed,source_key) DO NOTHING"
            ),
            {"f": feed, "k": key, "ts": observed, "p": json.dumps(payload, default=str)},
        )


async def coinbase_once(backfill_minutes: int = 300) -> int:
    count = 0
    async with httpx.AsyncClient(timeout=15) as client:
        for product in ("BTC-USD", "ETH-USD"):
            symbol = product.replace("-", "/")
            end = datetime.now(UTC).replace(second=0, microsecond=0)
            start = end - timedelta(minutes=backfill_minutes)
            cursor = start
            while cursor < end:
                stop = min(cursor + timedelta(minutes=300), end)
                payload = await get(
                    client,
                    f"{COINBASE}/products/{product}/candles",
                    {
                        "start": str(int(cursor.timestamp())),
                        "end": str(int(stop.timestamp())),
                        "granularity": "ONE_MINUTE",
                        "limit": "350",
                    },
                )
                async with transaction() as db:
                    for row in payload["candles"]:
                        ts = datetime.fromtimestamp(int(row["start"]), UTC)
                        if ts >= end:
                            continue
                        candle = Candle.model_validate(
                            {
                                "symbol": symbol,
                                "ts": ts,
                                "available_at": datetime.now(UTC),
                                **{
                                    k: str(row[k])
                                    for k in ("open", "high", "low", "close", "volume")
                                },
                            }
                        )
                        await db.execute(
                            text(
                                "INSERT INTO market_candles(symbol,timeframe,ts_utc,available_at,open,high,low,close,volume) VALUES(:s,'ONE_MINUTE',:ts,:a,:o,:h,:l,:c,:v) ON CONFLICT DO NOTHING"
                            ),
                            {
                                "s": symbol,
                                "ts": ts,
                                "a": candle.available_at,
                                "o": candle.open,
                                "h": candle.high,
                                "l": candle.low,
                                "c": candle.close,
                                "v": candle.volume,
                            },
                        )
                        count += 1
                cursor = stop
                await asyncio.sleep(0.6)
            payload = await get(
                client, f"{COINBASE}/product_book", {"product_id": product, "limit": "50"}
            )
            raw = payload["pricebook"]
            stamp = datetime.fromisoformat(raw["time"].replace("Z", "+00:00"))
            book = Book.model_validate(
                {
                    "symbol": symbol,
                    "ts": stamp,
                    "bid": str(raw["bids"][0]["price"]),
                    "ask": str(raw["asks"][0]["price"]),
                    "bid_size": str(raw["bids"][0]["size"]),
                    "ask_size": str(raw["asks"][0]["size"]),
                }
            )
            async with transaction() as db:
                await db.execute(
                    text(
                        "INSERT INTO books(symbol,ts_utc,bid,ask,bid_size,ask_size) VALUES(:s,:t,:b,:a,:bs,:as_) ON CONFLICT(symbol) DO UPDATE SET ts_utc=excluded.ts_utc,bid=excluded.bid,ask=excluded.ask,bid_size=excluded.bid_size,ask_size=excluded.ask_size WHERE excluded.ts_utc>books.ts_utc"
                    ),
                    {
                        "s": symbol,
                        "t": stamp,
                        "b": book.bid,
                        "a": book.ask,
                        "bs": book.bid_size,
                        "as_": book.ask_size,
                    },
                )
            await record("coinbase", product + ":" + stamp.isoformat(), stamp, payload)
        await heartbeat("coinbase", stamp)
    return count


async def deribit_once() -> int:
    total = 0
    async with httpx.AsyncClient(timeout=15) as client:
        for asset in ("BTC", "ETH"):
            summary = (
                await get(
                    client,
                    f"{DERIBIT}/get_book_summary_by_currency",
                    {"currency": asset, "kind": "option"},
                )
            )["result"]
            # Summary endpoint has OI/IV but not signed delta. Fetch actual ticker greeks.
            by_expiry: dict[str, list[dict[str, Any]]] = {}
            for item in summary:
                name = item["instrument_name"]
                if D(str(item.get("open_interest", 0))) > 0:
                    by_expiry.setdefault(name.split("-")[1], []).append(item)
            if not by_expiry:
                raise RuntimeError("No option open interest")
            expiry = min(by_expiry, key=lambda s: datetime.strptime(s, "%d%b%y"))
            items = by_expiry[expiry]
            points: list[tuple[Decimal, Decimal, str]] = []
            raw_tickers: list[dict[str, Any]] = []
            # Bound request volume; incomplete coverage returns unknown skew.
            selected = sorted(items, key=lambda r: D(str(r.get("open_interest", 0))), reverse=True)[
                :40
            ]
            for item in selected:
                ticker = (
                    await get(
                        client, f"{DERIBIT}/ticker", {"instrument_name": item["instrument_name"]}
                    )
                )["result"]
                points.append(
                    (
                        D(str(ticker["greeks"]["delta"])),
                        D(str(ticker["mark_iv"])),
                        item["instrument_name"][-1],
                    )
                )
                raw_tickers.append(ticker)
                await asyncio.sleep(0.55)
            calls = sum(
                (D(str(r["open_interest"])) for r in items if r["instrument_name"].endswith("C")),
                D(0),
            )
            puts = sum(
                (D(str(r["open_interest"])) for r in items if r["instrument_name"].endswith("P")),
                D(0),
            )
            wall = max(items, key=lambda r: D(str(r["open_interest"])))
            now = datetime.now(UTC)
            async with transaction() as db:
                await db.execute(
                    text(
                        "INSERT INTO volatility_surface_snapshots(asset,ts_utc,skew_25d,oi_strike_proxy,put_call_oi_ratio,payload) VALUES(:a,:t,:s,:w,:r,CAST(:p AS jsonb))"
                    ),
                    {
                        "a": asset,
                        "t": now,
                        "s": skew_25d(points),
                        "w": D(wall["instrument_name"].split("-")[-2]),
                        "r": puts / calls if calls else None,
                        "p": json.dumps(
                            {
                                "expiry": expiry,
                                "tickers": raw_tickers,
                                "label": "OI concentration proxy; dealer positioning unknown",
                            },
                            default=str,
                        ),
                    },
                )
            await record(
                "deribit",
                asset + ":" + now.isoformat(),
                now,
                {"expiry": expiry, "tickers": raw_tickers},
            )
            total += len(points)
    await heartbeat("deribit")
    return total


async def polymarket_metadata() -> list[dict[str, Any]]:
    async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
        cached = await redis.get("poly:metadata")
        if cached:
            return list(json.loads(cached))
        async with httpx.AsyncClient(timeout=15) as client:
            data = await get(
                client, f"{GAMMA}/markets", {"active": "true", "closed": "false", "limit": "100"}
            )
        words = (
            "fed ",
            "fomc",
            "bitcoin",
            "ethereum",
            "stablecoin",
            "interest rate",
            "etf",
            "inflation",
        )
        selected = [m for m in data if any(word in m.get("question", "").lower() for word in words)]
        await redis.set("poly:metadata", json.dumps(selected, default=str), ex=60)
        return selected


async def polymarket_stream() -> None:
    import websockets

    while True:
        try:
            markets = await polymarket_metadata()
            mapping: dict[str, dict[str, Any]] = {}
            for market in markets:
                ids = market.get("clobTokenIds", [])
                ids = json.loads(ids) if isinstance(ids, str) else ids
                for asset_id in ids:
                    mapping[asset_id] = market
            if not mapping:
                raise RuntimeError(
                    "No approved macro markets discovered; configure curated market IDs"
                )
            async with websockets.connect(POLY_WS, ping_interval=20, open_timeout=15) as ws:
                await ws.send(json.dumps({"assets_ids": list(mapping), "type": "market"}))
                deadline = asyncio.get_running_loop().time() + 55
                while asyncio.get_running_loop().time() < deadline:
                    try:
                        message = await asyncio.wait_for(ws.recv(), timeout=10)
                    except TimeoutError:
                        await ws.send("PING")
                        continue
                    if message == "PONG":
                        continue
                    events = json.loads(message, parse_float=Decimal)
                    for event in events if isinstance(events, list) else [events]:
                        await store_poly_event(event, mapping)
        except (
            httpx.HTTPError,
            OSError,
            ValueError,
            RuntimeError,
            websockets.exceptions.WebSocketException,
        ) as exc:
            log.warning("polymarket_reconnect", extra={"reason": str(exc)})
            await asyncio.sleep(5)


async def store_poly_event(event: dict[str, Any], mapping: dict[str, dict[str, Any]]) -> None:
    if event.get("event_type") != "last_trade_price":
        return
    asset_id = str(event["asset_id"])
    price = D(str(event["price"]))
    if not 0 <= price <= 1:
        raise ValueError("Invalid probability")
    observed = datetime.fromtimestamp(int(event["timestamp"]) / 1000, UTC)
    question = mapping.get(asset_id, {}).get("question", "Unmapped market")
    async with transaction() as db:
        prior = await rows(
            db,
            "SELECT prob_after FROM polymarket_shocks WHERE market_id=:id AND ts_utc<=:t AND ts_utc>=:floor ORDER BY ts_utc LIMIT 1",
            {"id": asset_id, "t": observed, "floor": observed - timedelta(minutes=15)},
        )
        before = prior[0]["prob_after"] if prior else None
        delta = price - before if before is not None else None
        # Trade-size burst baseline is not yet established: no asserted shock alert.
        await db.execute(
            text(
                "INSERT INTO polymarket_shocks(market_id,ts_utc,question,prob_before,prob_after,delta_15m,volume_usd,is_shock_alert) VALUES(:id,:t,:q,:b,:a,:d,:v,false) ON CONFLICT DO NOTHING"
            ),
            {
                "id": asset_id,
                "t": observed,
                "q": question,
                "b": before,
                "a": price,
                "d": delta,
                "v": price * D(str(event.get("size", 0))),
            },
        )
    await record("polymarket", asset_id + ":" + str(event["timestamp"]), observed, event)
    await heartbeat("polymarket", observed)


async def rpc(client: httpx.AsyncClient, method: str, params: list[Any]) -> Any:
    response = await client.post(
        settings().eth_rpc_url, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    )
    response.raise_for_status()
    payload = response.json()
    if "error" in payload:
        raise RuntimeError(str(payload["error"]))
    return payload["result"]


async def ethereum_once() -> int:
    if not settings().eth_rpc_url:
        raise RuntimeError("ETH_RPC_URL required; stablecoin feed remains unavailable")
    count = 0
    async with httpx.AsyncClient(timeout=30) as client:
        if int(await rpc(client, "eth_chainId", []), 16) != 1:
            raise ValueError("Ethereum mainnet required")
        finalized = await rpc(client, "eth_getBlockByNumber", ["finalized", False])
        end = int(finalized["number"], 16)
        async with transaction() as db:
            checkpoint = await rows(
                db, "SELECT checkpoint FROM feed_checkpoints WHERE feed='ethereum'"
            )
        start = int(checkpoint[0]["checkpoint"]) + 1 if checkpoint else max(0, end - 100)
        stop = min(end, start + 999)
        if start > end:
            await heartbeat("ethereum")
            return 0
        logs = await rpc(
            client,
            "eth_getLogs",
            [
                {
                    "address": list(TOKENS),
                    "fromBlock": hex(start),
                    "toBlock": hex(stop),
                    "topics": [TRANSFER],
                }
            ],
        )
        for item in logs:
            if item.get("removed") or len(item["topics"]) != 3:
                continue
            source, dest = item["topics"][1:]
            if source != ZERO and dest != ZERO:
                continue
            block = await rpc(client, "eth_getBlockByNumber", [item["blockNumber"], False])
            if block["hash"] != item["blockHash"]:
                raise RuntimeError("Finalized block hash mismatch")
            amount = D(int(item["data"], 16)) / D(10**6)
            async with transaction() as db:
                await db.execute(
                    text(
                        "INSERT INTO stablecoin_flows(tx_hash,log_index,block_number,block_hash,ts_utc,token,amount,direction) VALUES(:tx,:i,:n,:h,:t,:token,:a,:d) ON CONFLICT DO NOTHING"
                    ),
                    {
                        "tx": item["transactionHash"],
                        "i": int(item["logIndex"], 16),
                        "n": int(item["blockNumber"], 16),
                        "h": item["blockHash"],
                        "t": datetime.fromtimestamp(int(block["timestamp"], 16), UTC),
                        "token": TOKENS[item["address"].lower()],
                        "a": amount,
                        "d": "mint" if source == ZERO else "burn",
                    },
                )
            count += 1
        async with transaction() as db:
            await db.execute(
                text(
                    "INSERT INTO feed_checkpoints(feed,checkpoint) VALUES('ethereum',:n) ON CONFLICT(feed) DO UPDATE SET checkpoint=excluded.checkpoint"
                ),
                {"n": stop},
            )
        await record(
            "ethereum",
            str(stop),
            datetime.now(UTC),
            {"finalized_scanned_to": stop, "finalized_head": end, "mint_burn_logs": count},
        )
        if stop == end:
            await heartbeat("ethereum")
    return count


async def loop(feed: str, action: Any, interval: int) -> None:
    while True:
        try:
            await action()
        except Exception:
            log.exception("feed_cycle_failed", extra={"feed": feed})
        await asyncio.sleep(interval)


async def main() -> None:
    await asyncio.gather(
        loop("coinbase", coinbase_once, 5),
        loop("deribit", deribit_once, 120),
        loop("ethereum", ethereum_once, 30),
        polymarket_stream(),
    )


if __name__ == "__main__":
    asyncio.run(main())
