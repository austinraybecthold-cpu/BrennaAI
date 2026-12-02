import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from cryptography.fernet import Fernet
from fastapi import Cookie, Depends, HTTPException, Request
from sqlalchemy import text

from .config import settings
from .db import rows, transaction

hasher = PasswordHasher()
COOKIE = "brenna_session"


def cipher() -> Fernet:
    return Fernet(base64.urlsafe_b64encode(bytes.fromhex(settings().encryption_master_key)))


def hash_password(password: str) -> str:
    return hasher.hash(password)


def check_password(stored: str, password: str) -> bool:
    try:
        return hasher.verify(stored, password)
    except VerificationError:
        return False


def token(user_id: str, mfa: bool = False) -> str:
    return jwt.encode(
        {
            "sub": user_id,
            "mfa": mfa,
            "jti": secrets.token_hex(16),
            "iss": "brenna-local",
            "aud": "brenna-web",
            "exp": datetime.now(UTC) + timedelta(hours=8),
        },
        settings().jwt_secret_key,
        algorithm="HS256",
    )


def decode(value: str) -> dict[str, Any]:
    try:
        return dict(
            jwt.decode(
                value,
                settings().jwt_secret_key,
                algorithms=["HS256"],
                issuer="brenna-local",
                audience="brenna-web",
            )
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(401, "Session invalid or expired") from exc


async def current_user(
    request: Request, brenna_session: Annotated[str | None, Cookie()] = None
) -> dict[str, Any]:
    if not brenna_session:
        raise HTTPException(401, "Sign in required")
    claims = decode(brenna_session)
    try:
        identity = UUID(claims["sub"])
    except (ValueError, KeyError) as exc:
        raise HTTPException(401, "Invalid identity") from exc
    async with transaction(identity) as db:
        found = await rows(db, "SELECT * FROM users WHERE user_id=:id", {"id": identity})
    if not found:
        raise HTTPException(401, "Account unavailable")
    user = found[0]
    if user["mfa_enabled"] and not claims.get("mfa"):
        raise HTTPException(401, "MFA authentication required")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("origin") != settings().frontend_origin:
            raise HTTPException(403, "Origin check failed")
        header = request.headers.get("x-csrf-token", "")
        cookie = request.cookies.get("brenna_csrf", "")
        if not cookie or not hmac.compare_digest(header, cookie):
            raise HTTPException(403, "CSRF check failed")
    return user


User = Annotated[dict[str, Any], Depends(current_user)]


def ip_hash(ip: str) -> str:
    return hmac.new(
        bytes.fromhex(settings().encryption_master_key), ip.encode(), hashlib.sha256
    ).hexdigest()


async def entitlement(user: dict[str, Any], feature: str) -> None:
    async with transaction(user["user_id"]) as db:
        accepted = await rows(
            db,
            "SELECT 1 FROM legal_acceptances WHERE tenant_id=:id AND tos_version='2026-12-draft'",
            {"id": user["user_id"]},
        )
    if not accepted:
        raise HTTPException(403, "Accept current research terms first")
    tier = user["tier"]
    if user["subscription_status"] == "past_due":
        if not user["grace_until"] or user["grace_until"] <= datetime.now(UTC):
            tier = "observer"
    elif user["subscription_status"] not in ("active", "trialing"):
        tier = "observer"
    if feature == "paper" and tier not in ("pro", "desk"):
        raise HTTPException(403, "Analyst Pro required")
    if feature in ("replay", "export") and tier != "desk":
        raise HTTPException(403, "Desk required")


async def audit(db: Any, tenant: UUID, event: str, payload: str = "{}") -> None:
    await db.execute(
        text(
            "INSERT INTO audit_events(tenant_id,event_type,payload) VALUES(:id,:event,CAST(:payload AS jsonb))"
        ),
        {"id": tenant, "event": event, "payload": payload},
    )
