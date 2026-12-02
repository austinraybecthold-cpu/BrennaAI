"""Fail-closed local integration acceptance. Needs running Docker stack and real feed data.

This does NOT certify model alpha, security, external timestamps, or production readiness.
Run inside backend: docker compose exec backend python scripts/verify_phase1.py
"""

import asyncio
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

import asyncpg
import httpx

from quant.engine.receipts import verify_chain


async def main() -> None:
    api = os.getenv("API_BASE_URL", "http://localhost:8000")
    web = os.getenv("WEB_BASE_URL", "http://frontend:3000")
    origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
    url = os.environ["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://")
    conn = await asyncpg.connect(url)
    report = {"checked_at": datetime.now(UTC).isoformat(), "checks": {}, "phase1_complete": False}
    checks = report["checks"]
    try:
        role = await conn.fetchrow(
            "SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user"
        )
        assert not role["rolsuper"] and not role["rolbypassrls"], "Runtime role bypasses RLS"
        checks["runtime_role_non_bypass"] = True
        for name in (
            "market_candles",
            "polymarket_shocks",
            "volatility_surface_snapshots",
            "feed_observations",
        ):
            count = await conn.fetchval("SELECT count(*) FROM " + name)
            assert count > 0, f"No ingested rows: {name}"
            checks[name + "_rows"] = count
        # Zero mint/burn events is a valid quiet finalized interval. Check its ingestion checkpoint.
        assert (
            await conn.fetchval("SELECT count(*) FROM feed_checkpoints WHERE feed='ethereum'") > 0
        )
        checks["ethereum_finalized_checkpoint"] = True
        receipts = await conn.fetch(
            "SELECT envelope,prev_hash,sha256_hash FROM signal_receipts ORDER BY sequence"
        )
        chain = [dict(r) | {"envelope": json.loads(r["envelope"])} for r in receipts]
        assert verify_chain(chain), "Receipt chain invalid"
        checks["existing_receipt_chain_integrity"] = True
        checks["receipt_count"] = len(chain)
        # Two independent authenticated users; no subscription bypass is attempted.
        identities = []
        async with (
            httpx.AsyncClient(base_url=api, headers={"Origin": origin}, timeout=30) as a,
            httpx.AsyncClient(base_url=api, headers={"Origin": origin}, timeout=30) as b,
        ):
            for client in (a, b):
                response = await client.post(
                    "/api/v1/auth/register",
                    json={
                        "email": f"acceptance-{uuid4()}@example.invalid",
                        "password": uuid4().hex,
                        "accept_terms": True,
                    },
                )
                assert response.status_code == 201, response.text
                identity = (await client.get("/api/v1/auth/me")).json()["user_id"]
                identities.append(identity)
                client.headers["X-CSRF-Token"] = client.cookies.get("brenna_csrf", "")
            first, second = identities
            async with conn.transaction():
                await conn.execute("SELECT set_config('app.current_tenant_id',$1,true)", first)
                assert await conn.fetchval("SELECT count(*) FROM legal_acceptances") >= 1
                assert (
                    await conn.fetchval(
                        "SELECT count(*) FROM legal_acceptances WHERE tenant_id=$1::uuid", second
                    )
                    == 0
                )
                try:
                    async with conn.transaction():
                        await conn.execute(
                            "INSERT INTO user_watchlists(tenant_id,symbol) VALUES($1::uuid,'BTC/USD')",
                            second,
                        )
                except asyncpg.InsufficientPrivilegeError:
                    checks["rls_cross_tenant_write_rejected"] = True
                else:
                    raise AssertionError("RLS permitted cross-tenant write")
            checks["rls_cross_tenant_read_rejected"] = True
            s = await a.get("/api/v1/executive-summary")
            assert s.status_code == 200, s.text
            checks["authenticated_summary"] = True
            response = await a.post(
                "/api/v1/paper/orders",
                json={
                    "symbol": "BTC/USD",
                    "side": "BUY",
                    "qty": "999999",
                    "limit_price": "100000",
                    "idempotency_key": uuid4().hex,
                },
            )
            assert response.status_code == 403, "Observer must not bypass paid paper entitlement"
            checks["paper_entitlement_rejection"] = True
            async with a.stream(
                "POST",
                "/api/v1/war-room/stream",
                json={"prompt": "Summarize the available source observations"},
            ) as response:
                body = (await response.aread()).decode()
                assert (
                    response.status_code == 200
                    and "event: complete" in body
                    and "event: error" not in body
                ), body
                checks["sse_evidence_review_complete"] = True
        async with httpx.AsyncClient(timeout=30) as client:
            for route in (
                "/",
                "/login",
                "/dashboard",
                "/war-room",
                "/replay",
                "/receipts",
                "/pricing",
                "/terms",
            ):
                assert (await client.get(web + route)).status_code == 200, route
            checks["frontend_routes"] = True
        report["integration_baseline_passed"] = True
        report["phase1_complete"] = False
        report["remaining_gates"] = [
            "paid-tier paper risk and concurrent idempotency drills",
            "live provider SSE + semantic grounding",
            "Stripe test lifecycle",
            "multi-year gap-free datasets",
            "out-of-sample economic lift",
            "browser authenticated E2E",
            "backup restore and production reviews",
        ]
    finally:
        await conn.close()
        Path("/tmp/phase1-acceptance.json").write_text(json.dumps(report, indent=2))
        print(json.dumps(report, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
