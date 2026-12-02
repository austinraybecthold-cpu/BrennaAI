"""Real local SQLite event store; production PostgreSQL adoption remains explicit.

Atomic tenant hash chains and optimistic stream versions. No simulated persistence.
"""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from .common import ZERO_HASH, Conflict, DomainError, canonical, digest, identifier, now

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS events (
 tenant TEXT NOT NULL, sequence INTEGER NOT NULL, stream TEXT NOT NULL,
 version INTEGER NOT NULL, actor TEXT NOT NULL, kind TEXT NOT NULL,
 recorded_at TEXT NOT NULL, data TEXT NOT NULL, previous TEXT NOT NULL, hash TEXT NOT NULL,
 PRIMARY KEY(tenant,sequence), UNIQUE(tenant,stream,version), UNIQUE(tenant,hash)
);
CREATE TRIGGER IF NOT EXISTS immutable_events_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TRIGGER IF NOT EXISTS immutable_events_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'append-only'); END;
"""


class Store:
    def __init__(self, path: str | Path):
        self.path = str(path)
        if self.path == ":memory:":
            raise DomainError(
                "Use a real temporary file for tests; connections are transaction scoped"
            )
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript(SCHEMA)

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self.path, timeout=15, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA synchronous=FULL")
        try:
            yield db
        finally:
            db.close()

    def read(self, tenant: str, stream: str | None = None) -> list[dict[str, Any]]:
        identifier(tenant)
        with self.connect() as db:
            if stream is None:
                found = db.execute(
                    "SELECT * FROM events WHERE tenant=? ORDER BY sequence", (tenant,)
                ).fetchall()
            else:
                found = db.execute(
                    "SELECT * FROM events WHERE tenant=? AND stream=? ORDER BY version",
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
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                row = db.execute(
                    "SELECT max(version) AS version FROM events WHERE tenant=? AND stream=?",
                    (tenant, stream),
                ).fetchone()
                current = int(row["version"] or 0)
                if current != expected_version:
                    raise Conflict("Stream version changed; reload before retrying")
                last = db.execute(
                    "SELECT sequence,hash FROM events WHERE tenant=? ORDER BY sequence DESC LIMIT 1",
                    (tenant,),
                ).fetchone()
                envelope = {
                    "tenant": tenant,
                    "sequence": int(last["sequence"]) + 1 if last else 1,
                    "stream": stream,
                    "version": current + 1,
                    "actor": actor,
                    "kind": kind,
                    "recorded_at": now().isoformat(),
                    "data": json.loads(serialized),
                    "previous": last["hash"] if last else ZERO_HASH,
                }
                envelope["hash"] = digest(envelope)
                db.execute(
                    "INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)",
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
                db.execute("COMMIT")
                return envelope
            except BaseException:
                db.execute("ROLLBACK")
                raise

    def verify(self, tenant: str) -> bool:
        previous = ZERO_HASH
        streams: dict[str, int] = {}
        for sequence, row in enumerate(self.read(tenant), 1):
            hashed = row.pop("hash")
            streams[row["stream"]] = streams.get(row["stream"], 0) + 1
            if (
                row["previous"] != previous
                or row["sequence"] != sequence
                or row["version"] != streams[row["stream"]]
                or digest(row) != hashed
            ):
                return False
            previous = hashed
        return True
