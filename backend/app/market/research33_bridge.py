"""Authenticated FastAPI bridge mounting brenna33 onto BrennaAI's multi-tenant organization & RBAC context."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Callable

from fastapi import Depends, FastAPI, Request
from sqlalchemy.orm import Session

from backend.app.platform.config import Settings
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.security import authenticate_request, enforce_product_access
from brenna33.api import create_app as create_brenna33_app
from brenna33.ports import EventStore
from brenna33.service import Actor
from brenna33.store import Store


def _map_platform_role(platform_role: str) -> str:
    """Map BrennaAI Membership.role to brenna33 Actor.role without inflating non-owners."""
    if platform_role in {"owner", "admin"}:
        return "owner"
    if platform_role == "approver":
        return "reviewer"
    if platform_role in {"analyst", "member"}:
        return "analyst"
    return "viewer"


def build_research33_subapp(
    *,
    session_factory: Callable[[], Session],
    settings: Settings,
    sqlite_path: str | Path | None = None,
) -> FastAPI:
    """Create the mounted /research33 FastAPI sub-application bound to trusted server AuthContext."""
    runtime_pg_dsn = os.environ.get("BRENNA33_RUNTIME_DSN", "").strip()
    event_store: EventStore
    if runtime_pg_dsn:
        from brenna33.postgres import PostgresStore

        event_store = PostgresStore(runtime_pg_dsn)
    else:
        default_file = Path(sqlite_path) if sqlite_path else Path("./data/research33.sqlite3")
        default_file.parent.mkdir(parents=True, exist_ok=True)
        event_store = Store(default_file)

    def trusted_actor(request: Request) -> Actor:
        db = session_factory()
        try:
            auth = authenticate_request(request, db, settings)
            enforce_product_access(db, auth, ProductKey.MARKET)
            return Actor(
                tenant=str(auth.tenant_id),
                user_id=str(auth.user_id),
                role=_map_platform_role(auth.role),
            )
        finally:
            db.close()

    return create_brenna33_app(store=event_store, actor_dependency=trusted_actor)
