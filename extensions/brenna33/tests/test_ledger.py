import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest

from brenna33.common import Conflict
from brenna33.store import Store


def test_chain_is_tenant_scoped(tmp_path):
    s = Store(tmp_path / "db")
    s.append("a", "x", "u", "created", {"value": "1"}, 0)
    s.append("b", "x", "u", "created", {"value": "2"}, 0)
    s.append("a", "x", "u", "updated", {"value": "3"}, 1)
    assert s.verify("a") and s.verify("b")
    assert len(s.read("a")) == 2 and s.read("b")[0]["data"]["value"] == "2"


def test_conflict_no_partial_write(tmp_path):
    s = Store(tmp_path / "db")
    s.append("a", "x", "u", "created", {}, 0)
    with pytest.raises(Conflict):
        s.append("a", "x", "u", "bad", {}, 0)
    assert len(s.read("a")) == 1 and s.verify("a")


@pytest.mark.parametrize("sql", ["UPDATE events SET data='{}'", "DELETE FROM events"])
def test_append_only(tmp_path, sql):
    s = Store(tmp_path / "db")
    s.append("a", "x", "u", "created", {}, 0)
    with s.connect() as db, pytest.raises(sqlite3.IntegrityError):
        db.execute(sql)


def test_concurrent_compare_and_swap(tmp_path):
    s = Store(tmp_path / "db")

    def write(i):
        try:
            s.append("a", "same", "u", "created", {"attempt": i}, 0)
            return True
        except Conflict:
            return False

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(write, range(8)))
    assert sum(results) == 1 and s.verify("a")


def test_independent_streams_share_atomic_chain(tmp_path):
    s = Store(tmp_path / "db")
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda i: s.append("a", f"s{i}", "u", "created", {}, 0), range(20)))
    assert len(s.read("a")) == 20 and s.verify("a")


def test_ledger_tamper_detected(tmp_path):
    s = Store(tmp_path / "db")
    s.append("a", "x", "u", "created", {"value": "1"}, 0)
    with s.connect() as db:
        db.execute("DROP TRIGGER immutable_events_update")
        db.execute("UPDATE events SET data=?", ('{"value":"2"}',))
    assert not s.verify("a")
