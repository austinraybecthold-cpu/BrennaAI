from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from .config import settings

_engine = None


def factory() -> async_sessionmaker[AsyncSession]:
    global _engine
    if _engine is None:
        _engine = create_async_engine(settings().database_url, pool_pre_ping=True)
    return async_sessionmaker(_engine, expire_on_commit=False)


@asynccontextmanager
async def transaction(tenant: UUID | None = None) -> AsyncIterator[AsyncSession]:
    async with factory()() as session, session.begin():
        if tenant:
            await session.execute(
                text("SELECT set_config('app.current_tenant_id', :tenant, true)"),
                {"tenant": str(tenant)},
            )
        yield session


async def rows(
    session: AsyncSession, sql: str, params: dict[str, Any] | None = None
) -> list[dict[str, Any]]:
    return [dict(row) for row in (await session.execute(text(sql), params or {})).mappings()]


async def close_engine() -> None:
    global _engine
    if _engine is not None:
        await _engine.dispose()
        _engine = None
