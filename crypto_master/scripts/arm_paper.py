"""Explicit local-only paper switch; there is no real exchange execution adapter."""

import asyncio
import sys

from redis.asyncio import Redis

from backend.app.config import settings


async def main() -> None:
    if sys.argv[1:] != ["--local-paper-only"]:
        raise SystemExit("Use --local-paper-only to arm the simulator")
    async with Redis.from_url(settings().redis_url) as redis:
        await redis.set("risk:global_kill", "armed", ex=3600)
    print("Local paper simulator armed for one hour; all pre-trade risk checks remain active.")


if __name__ == "__main__":
    asyncio.run(main())
