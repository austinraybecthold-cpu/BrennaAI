"""Local Business OS reference workflow. Adapters use synthetic records only."""

from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
import hashlib
import json
from pathlib import Path
import sqlite3
from uuid import uuid4


class Denied(Exception):
    pass


class Conflict(Exception):
    pass


def connect(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(path, isolation_level=None)
    db.row_factory = sqlite3.Row
    return db


@contextmanager
def transaction(path: Path):
    db = connect(path)
    try:
        db.execute("BEGIN IMMEDIATE")
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


PRODUCTS = frozenset({"market", "treasury", "business_os"})


class Workflow:
    def __init__(self, state: Path, source: Path):
        if state.resolve() == source.resolve():
            raise ValueError("State and fixture source must be separate")
        self.state = state
        self.source = source
        with transaction(state) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS actions (
                id TEXT PRIMARY KEY, tenant TEXT NOT NULL, issue TEXT NOT NULL,
                proposer TEXT NOT NULL, approver TEXT, digest TEXT NOT NULL,
                state TEXT NOT NULL, acknowledgment TEXT, evidence TEXT,
                approval_expires REAL, approval_policy INTEGER,
                idem TEXT NOT NULL, UNIQUE (tenant, idem))""")
            db.execute("""CREATE TABLE IF NOT EXISTS access (
                tenant TEXT, actor TEXT, role TEXT, PRIMARY KEY (tenant, actor))""")
            db.execute("""CREATE TABLE IF NOT EXISTS subscriptions (
                tenant TEXT, product TEXT, PRIMARY KEY (tenant, product))""")
            db.execute("""CREATE TABLE IF NOT EXISTS policy (
                tenant TEXT PRIMARY KEY, revision INTEGER NOT NULL)""")
        with transaction(source) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS issues (
                tenant TEXT, issue TEXT, status TEXT NOT NULL, resolved_by TEXT,
                PRIMARY KEY (tenant, issue))""")

    def seed(self, tenant: str, issue: str):
        with transaction(self.state) as db:
            db.execute("INSERT OR IGNORE INTO policy VALUES (?,1)", (tenant,))
            db.execute("INSERT OR IGNORE INTO subscriptions VALUES (?,'business_os')", (tenant,))
            db.executemany("INSERT OR IGNORE INTO access VALUES (?, ?, ?)", [
                (tenant, "fixture-operator", "operator"),
                (tenant, "fixture-approver", "approver"),
            ])
        with transaction(self.source) as db:
            db.execute("INSERT OR IGNORE INTO issues VALUES (?, ?, 'open', NULL)", (tenant, issue))

    def set_subscriptions(self, tenant, products):
        """Fixture setup only."""
        products = frozenset(products)
        if not products <= PRODUCTS:
            raise ValueError("Unknown product")
        with transaction(self.state) as db:
            db.execute("DELETE FROM subscriptions WHERE tenant=?", (tenant,))
            db.executemany("INSERT INTO subscriptions VALUES (?,?)", [(tenant, product) for product in products])

    def cancel_subscription(self, tenant, product):
        with transaction(self.state) as db:
            db.execute("DELETE FROM subscriptions WHERE tenant=? AND product=?", (tenant, product))

    @staticmethod
    def has_product(db, tenant, product):
        return db.execute("SELECT 1 FROM subscriptions WHERE tenant=? AND product=?", (tenant, product)).fetchone() is not None

    def can_access_product(self, tenant, actor, product):
        with transaction(self.state) as db:
            membership = db.execute("SELECT 1 FROM access WHERE tenant=? AND actor=?", (tenant, actor)).fetchone()
            return membership is not None and self.has_product(db, tenant, product)

    def change_policy(self, tenant):
        with transaction(self.state) as db:
            db.execute("UPDATE policy SET revision=revision+1 WHERE tenant=?", (tenant,))

    @staticmethod
    def authorize(db, tenant, actor, role):
        row = db.execute("SELECT role FROM access WHERE tenant=? AND actor=?", (tenant, actor)).fetchone()
        if row is None or row["role"] != role or not Workflow.has_product(db, tenant, "business_os"):
            raise Denied("Fixture operation denied")

    @staticmethod
    def load(db, tenant, action):
        row = db.execute("SELECT * FROM actions WHERE id=? AND tenant=?", (action, tenant)).fetchone()
        if row is None:
            raise Denied("Action unavailable")
        return row

    def propose(self, tenant: str, actor: str, issue: str, key: str) -> str:
        if not key or not issue:
            raise ValueError("Issue and idempotency key are required")
        payload = json.dumps([tenant, issue, "resolve_issue"], separators=(",", ":"))
        digest = hashlib.sha256(payload.encode()).hexdigest()
        with transaction(self.state) as db:
            self.authorize(db, tenant, actor, "operator")
            existing = db.execute("SELECT id,digest FROM actions WHERE tenant=? AND idem=?", (tenant, key)).fetchone()
            if existing is not None:
                if digest != existing["digest"]:
                    raise Conflict("Idempotency key contains a different action")
                return existing["id"]
            action = str(uuid4())
            db.execute(
                """INSERT INTO actions (id,tenant,issue,proposer,digest,state,idem)
                VALUES (?,?,?,?,?,'awaiting_approval',?)""",
                (action, tenant, issue, actor, digest, key),
            )
            return action

    def approve(self, tenant: str, actor: str, action: str, digest: str, *, now: datetime | None = None) -> None:
        with transaction(self.state) as db:
            self.authorize(db, tenant, actor, "approver")
            row = self.load(db, tenant, action)
            if row["state"] != "awaiting_approval" or digest != row["digest"]:
                raise Conflict("Approval requires the pending payload digest")
            if actor == row["proposer"]:
                raise Denied("A distinct approver is required")
            expires = ((now or datetime.now(UTC)) + timedelta(minutes=5)).timestamp()
            revision = db.execute("SELECT revision FROM policy WHERE tenant=?", (tenant,)).fetchone()[0]
            db.execute(
                "UPDATE actions SET state='queued',approver=?,approval_expires=?,approval_policy=? WHERE id=?",
                (actor, expires, revision, action),
            )

    def execute_fixture(self, tenant: str, action: str, *, interrupt_after_write: bool = False, now: datetime | None = None):
        """Trusted local worker entry point. The fixture supports durable replay by action ID."""
        with transaction(self.state) as db:
            row = self.load(db, tenant, action)
            if row["state"] in {"acknowledged", "unverified", "independently_verified"}:
                return
            if row["state"] != "queued":
                raise Conflict("Action is not queued")
            self.authorize(db, tenant, row["approver"], "approver")
            self.authorize(db, tenant, row["proposer"], "operator")
            revision = db.execute("SELECT revision FROM policy WHERE tenant=?", (tenant,)).fetchone()[0]
            if revision != row["approval_policy"]:
                raise Denied("Approval policy revision is stale")
            if (now or datetime.now(UTC)).timestamp() >= row["approval_expires"]:
                raise Denied("Approval expired")
            with transaction(self.source) as source:
                issue = source.execute(
                    "SELECT * FROM issues WHERE tenant=? AND issue=?",
                    (tenant, row["issue"]),
                ).fetchone()
                if issue is None or (issue["status"] != "open" and issue["resolved_by"] != action):
                    raise Conflict("Fixture issue unavailable for this action")
                if issue["status"] == "open":
                    source.execute(
                        "UPDATE issues SET status='resolved',resolved_by=? WHERE tenant=? AND issue=?",
                        (action, tenant, row["issue"]),
                    )
            if interrupt_after_write:
                raise RuntimeError("Simulated worker interruption")
            db.execute("UPDATE actions SET state='acknowledged',acknowledgment=? WHERE id=?", (action, action))

    def verify(self, tenant: str, action: str, *, readback_available: bool = True) -> str:
        with transaction(self.state) as db:
            row = self.load(db, tenant, action)
            if row["state"] == "independently_verified":
                return row["state"]
            if row["state"] not in {"acknowledged", "unverified"}:
                raise Conflict("Action has no execution acknowledgment")
            observed = self.read_source(tenant, row["issue"]) if readback_available else None
            matched = observed is not None and observed["status"] == "resolved" and observed["resolved_by"] == action
            state = "independently_verified" if matched else "unverified"
            proof = {
                "mode": "local_fixture",
                "method": "separate read-only SQLite connection",
                "issue": row["issue"],
                "observed_status": observed["status"] if observed else None,
                "action_matches": matched,
            }
            db.execute("UPDATE actions SET state=?,evidence=? WHERE id=?", (state, json.dumps(proof), action))
            return state

    def read_source(self, tenant: str, issue: str):
        from contextlib import closing
        with closing(sqlite3.connect(self.source.resolve().as_uri() + "?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            return db.execute("SELECT status,resolved_by FROM issues WHERE tenant=? AND issue=?", (tenant, issue)).fetchone()

    def receipt(self, tenant: str, actor: str, action: str) -> dict:
        with transaction(self.state) as db:
            self.authorize(db, tenant, actor, "operator")
            row = self.load(db, tenant, action)
            return {
                "id": row["id"], "digest": row["digest"], "state": row["state"],
                "approved_by": row["approver"], "acknowledgment": row["acknowledgment"],
                "evidence": json.loads(row["evidence"]) if row["evidence"] else None,
            }
