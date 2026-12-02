import asyncio
import csv
import io
import json
import logging
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

import pyotp
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from redis.asyncio import Redis
from sqlalchemy import text

from quant.engine.backtest import run
from quant.engine.contracts import Candle, PaperOrder
from quant.engine.receipts import GENESIS, seal

from . import billing, paper, war_room
from .auth import (
    COOKIE,
    User,
    audit,
    check_password,
    cipher,
    entitlement,
    hash_password,
    ip_hash,
    token,
)
from .config import settings
from .db import close_engine, rows, transaction
from .redis_scripts import atomic_int

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings()
    try:
        yield
    finally:
        await close_engine()


app = FastAPI(title="BrennaAI Crypto Intelligence", version="0.1.0", lifespan=lifespan)

# Fixed local development origin; no cross-origin credential wildcards.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Credentials(Form):
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=12, max_length=128)
    totp_code: str = ""
    accept_terms: bool = False


class Code(Form):
    code: str = Field(pattern=r"^\d{6}$")


class Prompt(Form):
    prompt: str = Field(min_length=5, max_length=2000)


class Replay(Form):
    symbol: Literal["BTC/USD", "ETH/USD"] = "BTC/USD"
    strategy: Literal["trend", "mean_reversion", "breakout", "buy_hold"] = "trend"
    lookback: int = Field(default=20, ge=2, le=200)
    bars: int = Field(default=500, ge=30, le=10000)


class Checkout(Form):
    tier: Literal["pro", "desk"]


async def limit(key: str, maximum: int = 10) -> None:
    async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
        script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n"
        count = await atomic_int(redis, script, ["rate:" + key], [])
        if count > maximum:
            raise HTTPException(429, "Request limit exceeded; try again shortly")


def session_cookies(response: Response, identity: str, mfa: bool = False) -> None:
    response.set_cookie(
        COOKIE, token(identity, mfa), httponly=True, samesite="strict", secure=False, max_age=28800
    )
    response.set_cookie(
        "brenna_csrf",
        secrets.token_urlsafe(32),
        httponly=False,
        samesite="strict",
        secure=False,
        max_age=28800,
    )


@app.get("/health/live")
async def health() -> dict[str, str]:
    return {"status": "alive", "mode": "local_research_and_paper_only"}


@app.get("/health/ready")
async def ready() -> dict[str, str]:
    async with transaction() as db:
        await db.execute(text("SELECT 1 FROM users LIMIT 1"))
        role = (
            await rows(db, "SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user")
        )[0]
        if role["rolsuper"] or role["rolbypassrls"]:
            raise HTTPException(503, "Unsafe database runtime role")
    async with Redis.from_url(settings().redis_url) as redis:
        await redis.ping()
    return {"status": "ready"}


@app.post("/api/v1/auth/register", status_code=201)
async def register(form: Credentials, request: Request, response: Response) -> dict[str, str]:
    if request.headers.get("origin") != settings().frontend_origin:
        raise HTTPException(403, "Origin check failed")
    await limit("signup:" + ip_hash(request.client.host if request.client else "unknown"), 5)
    if not form.accept_terms:
        raise HTTPException(422, "Research terms must be accepted")
    from sqlalchemy.exc import IntegrityError

    try:
        async with transaction() as db:
            result = await rows(
                db,
                "INSERT INTO users(email,password_hash) VALUES(:e,:p) RETURNING user_id",
                {
                    "e": form.email.strip().lower(),
                    "p": await asyncio.to_thread(hash_password, form.password),
                },
            )
            identity = result[0]["user_id"]
            await db.execute(
                text("SELECT set_config('app.current_tenant_id',:id,true)"), {"id": str(identity)}
            )
            await db.execute(
                text(
                    "INSERT INTO legal_acceptances(tenant_id,tos_version,risk_version,ip_hash) VALUES(:id,'2026-12-draft','2026-12-draft',:ip)"
                ),
                {
                    "id": identity,
                    "ip": ip_hash(request.client.host if request.client else "unknown"),
                },
            )
            await audit(db, identity, "account_registered")
    except IntegrityError as exc:
        raise HTTPException(409, "Account cannot be created with those details") from exc
    session_cookies(response, str(identity))
    return {"status": "created"}


@app.post("/api/v1/auth/login")
async def login(form: Credentials, request: Request, response: Response) -> dict[str, str]:
    if request.headers.get("origin") != settings().frontend_origin:
        raise HTTPException(403, "Origin check failed")
    await limit("login:" + ip_hash(request.client.host if request.client else "unknown"))
    async with transaction() as db:
        found = await rows(
            db, "SELECT * FROM users WHERE email=:e", {"e": form.email.strip().lower()}
        )
    # Equal password-hash work even when an account does not exist.
    stored = (
        found[0]["password_hash"]
        if found
        else await asyncio.to_thread(hash_password, secrets.token_hex(24))
    )
    correct = await asyncio.to_thread(check_password, stored, form.password)
    if not found or not correct:
        raise HTTPException(401, "Invalid credentials")
    user = found[0]
    mfa = bool(user["mfa_enabled"])
    if mfa:
        secret = cipher().decrypt(user["totp_secret"].encode()).decode()
        if not pyotp.TOTP(secret).verify(form.totp_code, valid_window=0):
            raise HTTPException(401, "Valid MFA code required")
        async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
            accepted = await redis.set(
                f"mfa:used:{user['user_id']}:{form.totp_code}", "1", ex=90, nx=True
            )
            if not accepted:
                raise HTTPException(401, "MFA code already used")
    async with transaction(user["user_id"]) as db:
        await audit(db, user["user_id"], "login", json.dumps({"mfa": mfa}))
    session_cookies(response, str(user["user_id"]), mfa)
    return {"status": "authenticated"}


@app.post("/api/v1/auth/logout")
async def logout(user: User, response: Response) -> dict[str, str]:
    response.delete_cookie(COOKIE)
    response.delete_cookie("brenna_csrf")
    return {"status": "signed_out"}


@app.get("/api/v1/auth/me")
async def me(user: User) -> dict[str, Any]:
    return {
        key: user[key]
        for key in ("user_id", "email", "tier", "role", "mfa_enabled", "subscription_status")
    }


@app.post("/api/v1/auth/mfa/setup")
async def mfa_setup(user: User) -> dict[str, str]:
    if user["mfa_enabled"]:
        raise HTTPException(409, "MFA already enabled")
    secret = pyotp.random_base32()
    async with transaction(user["user_id"]) as db:
        await db.execute(
            text("UPDATE users SET totp_secret=:s WHERE user_id=:id"),
            {"s": cipher().encrypt(secret.encode()).decode(), "id": user["user_id"]},
        )
    return {
        "secret": secret,
        "uri": pyotp.TOTP(secret).provisioning_uri(user["email"], issuer_name="BrennaAI Local"),
    }


@app.post("/api/v1/auth/mfa/confirm")
async def mfa_confirm(form: Code, user: User, response: Response) -> dict[str, str]:
    await limit("mfa-confirm:" + str(user["user_id"]), 5)
    if not user["totp_secret"] or user["mfa_enabled"]:
        raise HTTPException(409, "Start MFA setup first")
    secret = cipher().decrypt(user["totp_secret"].encode()).decode()
    if not pyotp.TOTP(secret).verify(form.code, valid_window=0):
        raise HTTPException(422, "Invalid code")
    async with transaction(user["user_id"]) as db:
        await db.execute(
            text("UPDATE users SET mfa_enabled=true WHERE user_id=:id"), {"id": user["user_id"]}
        )
    session_cookies(response, str(user["user_id"]), True)
    return {"status": "enabled"}


@app.get("/api/v1/executive-summary")
async def summary(user: User) -> dict[str, Any]:
    await entitlement(user, "research")
    tier = billing.effective_tier(
        user["subscription_status"], user["tier"], user["grace_until"], datetime.now(UTC)
    )
    cutoff = datetime.now(UTC) - timedelta(minutes=15) if tier == "observer" else datetime.now(UTC)
    async with transaction(user["user_id"]) as db:
        candles = await rows(
            db,
            "SELECT DISTINCT ON(symbol) symbol,close,ts_utc,available_at FROM market_candles WHERE ts_utc<=:cutoff ORDER BY symbol,ts_utc DESC",
            {"cutoff": cutoff},
        )
        options = await rows(
            db,
            "SELECT DISTINCT ON(asset) asset,skew_25d,oi_strike_proxy,ts_utc FROM volatility_surface_snapshots WHERE ts_utc<=:cutoff ORDER BY asset,ts_utc DESC",
            {"cutoff": cutoff},
        )
        shocks = await rows(
            db,
            "SELECT * FROM polymarket_shocks WHERE ts_utc<=:cutoff ORDER BY ts_utc DESC LIMIT 10",
            {"cutoff": cutoff},
        )
        flows = await rows(
            db,
            "SELECT token,sum(CASE WHEN direction='mint' THEN amount ELSE -amount END) AS net_units FROM stablecoin_flows WHERE ts_utc BETWEEN :start AND :cutoff GROUP BY token",
            {"start": cutoff - timedelta(days=1), "cutoff": cutoff},
        )
    degraded = []
    async with Redis.from_url(settings().redis_url, decode_responses=True) as redis:
        for name, age in (
            ("coinbase", 15),
            ("polymarket", 300),
            ("deribit", 300),
            ("ethereum", 300),
        ):
            stamp = await redis.get("heartbeat:" + name)
            if (
                not stamp
                or not 0
                <= (datetime.now(UTC) - datetime.fromisoformat(stamp)).total_seconds()
                <= age
            ):
                degraded.append(name)
    return {
        "mode": "research_and_paper_only",
        "regime": "UNCLASSIFIED",
        "candles": candles,
        "options": options,
        "prediction_markets": shocks,
        "stablecoins": flows,
        "degraded_feeds": degraded,
        "delay_minutes": 15 if tier == "observer" else 0,
        "btc_vpin": None,
        "eth_vpin": None,
        "disclaimer": war_room.DISCLAIMER,
    }


@app.get("/api/v1/evidence/{record_id}")
async def source(record_id: UUID, user: User) -> dict[str, Any]:
    await entitlement(user, "research")
    delay = (
        15
        if billing.effective_tier(
            user["subscription_status"], user["tier"], user["grace_until"], datetime.now(UTC)
        )
        == "observer"
        else 0
    )
    async with transaction(user["user_id"]) as db:
        result = await rows(
            db,
            "SELECT * FROM feed_observations WHERE record_id=:id AND available_at<=:cutoff",
            {"id": record_id, "cutoff": datetime.now(UTC) - timedelta(minutes=delay)},
        )
    if not result:
        raise HTTPException(404, "Evidence unavailable")
    return result[0]


@app.post("/api/v1/paper/orders")
async def order(form: PaperOrder, user: User) -> dict[str, Any]:
    await entitlement(user, "paper")
    await limit("paper:" + str(user["user_id"]), 30)
    return await paper.submit(user["user_id"], form)


@app.get("/api/v1/paper/account")
async def account(user: User) -> dict[str, Any]:
    await entitlement(user, "paper")
    async with transaction(user["user_id"]) as db:
        account_rows = await rows(
            db, "SELECT * FROM paper_accounts WHERE tenant_id=:id", {"id": user["user_id"]}
        )
        orders = await rows(
            db,
            "SELECT * FROM paper_orders WHERE tenant_id=:id ORDER BY created_at DESC LIMIT 100",
            {"id": user["user_id"]},
        )
    return {
        "account": account_rows[0] if account_rows else None,
        "orders": orders,
        "simulation": True,
    }


@app.post("/api/v1/admin/kill-switch")
async def kill(user: User) -> dict[str, str]:
    if user["role"] != "admin" or not user["mfa_enabled"]:
        raise HTTPException(403, "Admin with MFA required")
    async with Redis.from_url(settings().redis_url) as redis:
        await redis.set("risk:global_kill", "killed")
    async with transaction(user["user_id"]) as db:
        await audit(db, user["user_id"], "global_kill_activated")
    return {"status": "killed"}


@app.post("/api/v1/war-room/stream")
async def debate(form: Prompt, user: User) -> StreamingResponse:
    await entitlement(user, "research")
    await limit("war:" + str(user["user_id"]), 5)

    async def events() -> Any:
        yield 'event: status\ndata: {"stage":"retrieval"}\n\n'
        progress: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        task = asyncio.create_task(war_room.build(user, form.prompt, progress))
        try:
            while not task.done() or not progress.empty():
                try:
                    brief = await asyncio.wait_for(progress.get(), timeout=1)
                    yield "event: brief\ndata: " + json.dumps(brief) + "\n\n"
                except TimeoutError:
                    if not task.done():
                        yield ": heartbeat\n\n"
            report = await task
            yield "event: complete\ndata: " + json.dumps(report) + "\n\n"
        except Exception:
            log.exception("war_room_failed")
            yield 'event: error\ndata: {"message":"Research unavailable; check evidence, quota, and provider configuration"}\n\n'
        finally:
            if not task.done():
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    log.info("research_cancelled")

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/v1/replay")
async def replay(form: Replay, user: User) -> dict[str, Any]:
    await entitlement(user, "replay")
    async with transaction(user["user_id"]) as db:
        raw = await rows(
            db,
            "SELECT * FROM market_candles WHERE symbol=:s ORDER BY ts_utc DESC LIMIT :n",
            {"s": form.symbol, "n": form.bars},
        )
        # Local historical replay explicitly uses completed bars, not claims of live point-in-time availability.
        candles = [
            Candle(
                symbol=r["symbol"],
                ts=r["ts_utc"],
                available_at=r["ts_utc"] + timedelta(minutes=1),
                open=r["open"],
                high=r["high"],
                low=r["low"],
                close=r["close"],
                volume=r["volume"],
            )
            for r in reversed(raw)
        ]
        try:
            report = run(candles, form.strategy, form.lookback)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        input_hash = seal(
            {"bars": [c.model_dump(mode="json") for c in candles], "params": form.model_dump()}
        )
        saved = await rows(
            db,
            "INSERT INTO replay_runs(tenant_id,strategy,input_hash,parameters,report) VALUES(:id,:s,:h,CAST(:p AS jsonb),CAST(:r AS jsonb)) RETURNING run_id",
            {
                "id": user["user_id"],
                "s": form.strategy,
                "h": input_hash,
                "p": form.model_dump_json(),
                "r": json.dumps(report),
            },
        )
    return {
        "run_id": saved[0]["run_id"],
        "input_hash": input_hash,
        "report": report,
        "historical_reconstruction": True,
    }


@app.get("/api/v1/receipts")
async def receipts(user: User) -> list[dict[str, Any]]:
    async with transaction(user["user_id"]) as db:
        return await rows(
            db,
            "SELECT * FROM signal_receipts WHERE tenant_id=:id ORDER BY sequence DESC LIMIT 100",
            {"id": user["user_id"]},
        )


@app.get("/api/v1/public/receipts/{receipt_id}")
async def verify(receipt_id: UUID) -> dict[str, Any]:
    async with transaction() as db:
        found = await rows(
            db,
            "SELECT * FROM signal_receipts WHERE receipt_id=:id AND public=true",
            {"id": receipt_id},
        )
    if not found:
        raise HTTPException(404, "Public receipt unavailable")
    row = found[0]
    return {
        "receipt_id": receipt_id,
        "envelope": row["envelope"],
        "prev_hash": row["prev_hash"],
        "sha256_hash": row["sha256_hash"],
        "payload_valid": seal(row["envelope"], row["prev_hash"]) == row["sha256_hash"],
        "external_timestamp_verified": False,
        "notice": "Hash integrity does not prove market accuracy, profitability, or independent publication time.",
    }


@app.post("/api/v1/receipts/seal/{record_id}")
async def seal_record(record_id: UUID, user: User) -> dict[str, Any]:
    await entitlement(user, "research")
    async with transaction(user["user_id"]) as db:
        # Global advisory lock serializes sequence/hash assignment across tenants.
        await db.execute(text("SELECT pg_advisory_xact_lock(684221)"))
        source = await rows(
            db, "SELECT * FROM feed_observations WHERE record_id=:id", {"id": record_id}
        )
        if not source:
            raise HTTPException(404, "Source not found")
        previous = await rows(
            db, "SELECT sha256_hash FROM signal_receipts ORDER BY sequence DESC LIMIT 1"
        )
        prev = previous[0]["sha256_hash"] if previous else GENESIS
        envelope = jsonable_encoder(
            {
                "record_id": record_id,
                "created_at": datetime.now(UTC),
                "source": source[0],
                "model_version": "evidence-v1",
            },
            custom_encoder={Decimal: str},
        )
        result = await rows(
            db,
            "INSERT INTO signal_receipts(tenant_id,envelope,prev_hash,sha256_hash) VALUES(:id,CAST(:e AS jsonb),:p,:h) RETURNING receipt_id,sha256_hash",
            {
                "id": user["user_id"],
                "e": json.dumps(envelope),
                "p": prev,
                "h": seal(envelope, prev),
            },
        )
    return result[0]


@app.get("/api/v1/pricing")
async def prices() -> dict[str, Any]:
    return {"tiers": billing.TIERS, "test_mode": True}


@app.post("/api/v1/billing/checkout")
async def checkout(form: Checkout, user: User) -> dict[str, str]:
    return {"url": await billing.checkout(user, form.tier)}


@app.post("/api/v1/billing/webhook")
async def stripe_webhook(request: Request) -> dict[str, str]:
    if int(request.headers.get("content-length", "0")) > 1000000:
        raise HTTPException(413, "Payload too large")
    return await billing.webhook(await request.body(), request.headers.get("stripe-signature", ""))


@app.get("/api/v1/export/orders.csv")
async def export(user: User) -> Response:
    await entitlement(user, "export")
    async with transaction(user["user_id"]) as db:
        records = await rows(
            db,
            "SELECT order_id,created_at,symbol,side,qty,fill_qty,fill_price,fee,risk_status FROM paper_orders WHERE tenant_id=:id ORDER BY created_at",
            {"id": user["user_id"]},
        )
    stream = io.StringIO()
    fields = [
        "order_id",
        "created_at",
        "symbol",
        "side",
        "qty",
        "fill_qty",
        "fill_price",
        "fee",
        "risk_status",
    ]
    writer = csv.DictWriter(stream, fieldnames=fields)
    writer.writeheader()
    writer.writerows(records)
    return Response(
        stream.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=paper_orders.csv"},
    )


@app.get("/api/v1/admin/dispute-packet/{identity}")
async def dispute(identity: UUID, user: User) -> dict[str, Any]:
    if user["role"] != "admin" or not user["mfa_enabled"]:
        raise HTTPException(403, "Admin with MFA required")
    async with transaction(identity) as db:
        legal = await rows(
            db, "SELECT * FROM legal_acceptances WHERE tenant_id=:id", {"id": identity}
        )
        activity = await rows(
            db,
            "SELECT event_type,created_at,payload FROM audit_events WHERE tenant_id=:id ORDER BY created_at",
            {"id": identity},
        )
        research = await rows(
            db,
            "SELECT session_id,created_at,total_tokens,mode FROM war_room_sessions WHERE tenant_id=:id",
            {"id": identity},
        )
    return {
        "user_id": identity,
        "legal_acceptances": legal,
        "activity": activity,
        "research": research,
        "format": "JSON evidence export; verify processor requirements before submission",
    }
