"""Optional synchronous psycopg event adapter; same envelope as SQLite.

Apply postgres/001_research33.sql separately. Never initialize schema as runtime role.
"""

import json
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from .common import ZERO_HASH, Conflict, DomainError, canonical, digest, identifier, now


class PostgresStore:
    def __init__(self, dsn: str):
        if not dsn.startswith(("postgresql://", "postgres://")):
            raise DomainError("PostgreSQL DSN required")
        self._dsn = dsn

    @contextmanager
    def connection(self, tenant: str) -> Iterator[Any]:
        import psycopg
        from psycopg.rows import dict_row

        identifier(tenant)
        with psycopg.connect(self._dsn, row_factory=dict_row) as db:
            with db.transaction():
                role = db.execute(
                    "SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user"
                ).fetchone()
                if role["rolsuper"] or role["rolbypassrls"]:
                    raise DomainError("Runtime role bypasses tenant isolation")
                db.execute("SELECT set_config('app.current_tenant_id',%s,true)", (tenant,))
                yield db

    def read(self, tenant: str, stream: str | None = None) -> list[dict[str, Any]]:
        with self.connection(tenant) as db:
            if stream is None:
                found = db.execute(
                    "SELECT * FROM research33.events WHERE tenant=%s ORDER BY sequence", (tenant,)
                ).fetchall()
            else:
                found = db.execute(
                    "SELECT * FROM research33.events WHERE tenant=%s AND stream=%s ORDER BY version",
                    (tenant, identifier(stream)),
                ).fetchall()
        return [dict(row) | {"data": json.loads(row["data"])} for row in found]

    def append(
        self,
        tenant: str,
        stream: str,
        actor: str,
        kind: str,
        data: dict[str, Any],
        expected_version: int,
    ) -> dict[str, Any]:
        for value in (tenant, stream, actor, kind):
            identifier(value)
        if expected_version < 0:
            raise DomainError("Negative expected version")
        serialized = canonical(data)
        with self.connection(tenant) as db:
            db.execute(
                "INSERT INTO research33.tenant_heads(tenant) VALUES(%s) ON CONFLICT DO NOTHING",
                (tenant,),
            )
            head = db.execute(
                "SELECT * FROM research33.tenant_heads WHERE tenant=%s FOR UPDATE", (tenant,)
            ).fetchone()
            row = db.execute(
                "SELECT coalesce(max(version),0) AS version FROM research33.events WHERE tenant=%s AND stream=%s",
                (tenant, stream),
            ).fetchone()
            if row["version"] != expected_version:
                raise Conflict("Stream version changed")
            envelope = {
                "tenant": tenant,
                "sequence": head["sequence"] + 1,
                "stream": stream,
                "version": expected_version + 1,
                "actor": actor,
                "kind": kind,
                "recorded_at": now().isoformat(),
                "data": json.loads(serialized),
                "previous": head["hash"],
            }
            envelope["hash"] = digest(envelope)
            db.execute(
                "INSERT INTO research33.events VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                (
                    tenant,
                    envelope["sequence"],
                    stream,
                    envelope["version"],
                    actor,
                    kind,
                    envelope["recorded_at"],
                    serialized,
                    envelope["previous"],
                    envelope["hash"],
                ),
            )
            db.execute(
                "UPDATE research33.tenant_heads SET sequence=%s,hash=%s WHERE tenant=%s",
                (envelope["sequence"], envelope["hash"], tenant),
            )
            return envelope

    def verify(self, tenant: str) -> bool:
        previous = ZERO_HASH
        streams: dict[str, int] = {}
        for sequence, row in enumerate(self.read(tenant), 1):
            hashed = row.pop("hash")
            streams[row["stream"]] = streams.get(row["stream"], 0) + 1
            if (
                row["sequence"] != sequence
                or row["previous"] != previous
                or row["version"] != streams[row["stream"]]
                or digest(row) != hashed
            ):
                return False
            previous = hashed
        return True
