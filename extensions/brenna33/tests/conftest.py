from datetime import UTC, datetime, timedelta

import pytest

from brenna33.service import Actor, Research
from brenna33.store import Store


@pytest.fixture
def research(tmp_path):
    return Research(Store(tmp_path / "research.db"))


@pytest.fixture
def owner():
    return Actor("tenant-a", "alice", "owner")


@pytest.fixture
def analyst():
    return Actor("tenant-a", "bob", "analyst")


@pytest.fixture
def other():
    return Actor("tenant-b", "eve", "owner")


@pytest.fixture
def source(research, owner):
    return research.create(
        owner,
        "source",
        {
            "observed_at": (datetime.now(UTC) - timedelta(seconds=1)).isoformat(),
            "payload": {"price": "100", "quote": {"bid": "99"}},
            "license_id": "test-license",
            "permitted": ["display", "derived", "export", "ai", "share"],
            "reconstructed": False,
        },
    )
