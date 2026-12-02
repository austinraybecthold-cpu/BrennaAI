"""Typed boundary for Redis' dynamically typed Lua command dispatcher."""

from __future__ import annotations

from typing import Protocol, cast

from redis.asyncio import Redis


class ScriptClient(Protocol):
    async def execute_command(self, *args: object) -> int: ...


async def atomic_int(redis: Redis[str], script: str, keys: list[str], args: list[object]) -> int:
    return int(
        await cast(ScriptClient, redis).execute_command("EVAL", script, len(keys), *keys, *args)
    )
