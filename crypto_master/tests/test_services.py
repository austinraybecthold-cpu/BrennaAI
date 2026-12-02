from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app.auth import check_password, cipher, decode, hash_password, token
from backend.app.billing import effective_tier
from backend.app.config import Settings
from backend.app.main import app
from backend.app.war_room import validate_citations

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def test_password_argon2():
    stored = hash_password("a-strong-test-password")
    assert stored.startswith("$argon2id$")
    assert check_password(stored, "a-strong-test-password")
    assert not check_password(stored, "incorrect-password")


def test_session_signing():
    value = token("123", True)
    assert decode(value)["sub"] == "123"
    assert decode(value)["mfa"] is True


def test_jwt_tamper():
    with pytest.raises(HTTPException):
        decode(token("123") + "broken")


def test_mfa_encryption():
    original = b"PRIVATE-MFA-SECRET"
    encrypted = cipher().encrypt(original)
    assert original not in encrypted
    assert cipher().decrypt(encrypted) == original


@pytest.mark.parametrize(
    "status,expected",
    [("active", "desk"), ("trialing", "desk"), ("canceled", "observer"), ("inactive", "observer")],
)
def test_tier_status(status, expected):
    assert effective_tier(status, "desk", None, NOW) == expected


def test_billing_grace():
    assert effective_tier("past_due", "pro", NOW + timedelta(seconds=1), NOW) == "pro"
    assert effective_tier("past_due", "pro", NOW, NOW) == "observer"


def test_production_config_blocked():
    with pytest.raises(ValidationError):
        Settings(environment="production")


def test_live_billing_blocked():
    with pytest.raises(ValidationError):
        Settings(stripe_secret_key="sk_live_forbidden")


def test_citation_rejects_nonexistent_id():
    with pytest.raises(ValueError):
        validate_citations({"cited_record_ids": ["invented"], "claims": []}, {"real"})


def test_claim_requires_source():
    with pytest.raises(ValueError):
        validate_citations(
            {"cited_record_ids": ["real"], "claims": [{"text": "A", "record_id": "fake"}]}, {"real"}
        )


def test_citation_valid():
    validate_citations(
        {
            "cited_record_ids": ["real"],
            "claims": [{"text": "Available observation", "record_id": "real"}],
        },
        {"real"},
    )


def test_health_no_database_dependency():
    with TestClient(app) as client:
        assert client.get("/health/live").json()["status"] == "alive"


def test_private_api_requires_auth():
    with TestClient(app) as client:
        assert client.get("/api/v1/executive-summary").status_code == 401
        assert (
            client.post(
                "/api/v1/paper/orders",
                json={
                    "symbol": "BTC/USD",
                    "side": "BUY",
                    "qty": "1",
                    "limit_price": "1",
                    "idempotency_key": "test-0001",
                },
            ).status_code
            == 401
        )


def test_openapi_contract_present():
    schema = app.openapi()
    assert "/api/v1/war-room/stream" in schema["paths"]
    assert "/api/v1/public/receipts/{receipt_id}" in schema["paths"]
    assert "idempotency_key" in schema["components"]["schemas"]["PaperOrder"]["required"]


def test_pricing_does_not_activate_live_billing():
    with TestClient(app) as client:
        result = client.get("/api/v1/pricing").json()
        assert result["test_mode"] is True
        assert result["tiers"]["desk"]["daily_debates"] == 60
