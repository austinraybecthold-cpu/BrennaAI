"""SQLAlchemy 2.x engine, session management, and PostgreSQL RLS tenant context."""
from __future__ import annotations

import uuid
from contextlib import contextmanager
from typing import Iterator

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


def make_engine(database_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, future=True, pool_pre_ping=True, connect_args=connect_args)
    if database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, class_=Session)


def set_tenant_context(session: Session, tenant_id: uuid.UUID) -> None:
    """Bind tenant_id to the current transaction for PostgreSQL RLS and local SQLite guards."""
    tid_str = str(tenant_id)
    session.info["tenant_id"] = tid_str
    dialect = session.bind.dialect.name if session.bind is not None else "sqlite"
    if dialect == "postgresql":
        session.execute(text("SET LOCAL app.current_tenant_id = :tid"), {"tid": tid_str})


def clear_tenant_context(session: Session) -> None:
    session.info.pop("tenant_id", None)
    dialect = session.bind.dialect.name if session.bind is not None else "sqlite"
    if dialect == "postgresql":
        session.execute(text("RESET app.current_tenant_id"))


@contextmanager
def tenant_transaction(factory: sessionmaker[Session], tenant_id: uuid.UUID) -> Iterator[Session]:
    session = factory()
    try:
        set_tenant_context(session, tenant_id)
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        clear_tenant_context(session)
        session.close()
