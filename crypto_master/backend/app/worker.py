import asyncio
from datetime import UTC, datetime
from typing import Any

from celery import Celery
from redis.asyncio import Redis
from sqlalchemy import text

from .config import settings
from .db import close_engine, transaction

celery_app = Celery("brenna", broker=settings().redis_url, backend=settings().redis_url)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={"expire-billing-grace": {"task": "brenna.expire_grace", "schedule": 60.0}},
)


async def expire() -> dict[str, str]:
    async with transaction() as db:
        await db.execute(
            text(
                "UPDATE users SET tier='observer' WHERE subscription_status='past_due' AND grace_until<=now() AND tier<>'observer'"
            )
        )
    async with Redis.from_url(settings().redis_url) as redis:
        await redis.set("worker:last_success", datetime.now(UTC).isoformat(), ex=180)
    return {"status": "grace_periods_reconciled"}


def expire_grace() -> dict[str, Any]:
    async def execute() -> dict[str, Any]:
        try:
            return await expire()
        finally:
            await close_engine()

    return asyncio.run(execute())


celery_app.task(name="brenna.expire_grace")(expire_grace)
