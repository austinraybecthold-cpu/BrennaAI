"""Argon2id authentication, HttpOnly session management, and multi-gate authorization."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.config import Settings
from backend.app.platform.db import set_tenant_context
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.models import (
    CapabilityActivation,
    Membership,
    SubscriptionRecord,
    Tenant,
    User,
    UserSession,
)

_HASHER = PasswordHasher()


def hash_password(password: str) -> str:
    return _HASHER.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _HASHER.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def hash_session_token(raw_token: str, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_token.encode("utf-8"), hashlib.sha256).hexdigest()


def create_session(
    db: Session,
    settings: Settings,
    user: User,
    tenant_id: str,
    ttl_hours: int = 12,
    mfa_verified: bool = False,
) -> tuple[str, UserSession]:
    raw_token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    record = UserSession(
        token_hash=hash_session_token(raw_token, settings.session_secret),
        user_id=user.id,
        tenant_id=tenant_id,
        mfa_verified_at=now if mfa_verified else None,
        expires_at=now + timedelta(hours=ttl_hours),
    )
    db.add(record)
    db.flush()
    return raw_token, record


def set_session_cookie(response: Response, settings: Settings, raw_token: str) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env != "local",
        path="/",
    )


@dataclass(frozen=True)
class AuthContext:
    user_id: uuid.UUID
    tenant_id: uuid.UUID
    role: str
    policy_version: str
    mfa_verified: bool


def _as_aware_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def authenticate_request(request: Request, db: Session, settings: Settings) -> AuthContext:
    raw_token = request.cookies.get(settings.session_cookie_name)
    if not raw_token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            raw_token = auth_header[7:].strip()
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    token_digest = hash_session_token(raw_token, settings.session_secret)
    sess = db.execute(select(UserSession).where(UserSession.token_hash == token_digest)).scalar_one_or_none()
    now = datetime.now(UTC)
    if sess is None or sess.revoked_at is not None or _as_aware_utc(sess.expires_at) <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or revoked")

    membership = db.execute(
        select(Membership).where(Membership.tenant_id == sess.tenant_id, Membership.user_id == sess.user_id)
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tenant membership required")

    tenant = db.execute(select(Tenant).where(Tenant.id == sess.tenant_id)).scalar_one_or_none()
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tenant unavailable")
    if tenant.paused:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Tenant operations paused")

    set_tenant_context(db, uuid.UUID(sess.tenant_id))
    return AuthContext(
        user_id=uuid.UUID(sess.user_id),
        tenant_id=uuid.UUID(sess.tenant_id),
        role=membership.role,
        policy_version=tenant.policy_version,
        mfa_verified=sess.mfa_verified_at is not None,
    )


def enforce_product_access(
    db: Session,
    auth: AuthContext,
    product: ProductKey,
    *,
    allowed_roles: frozenset[str] | None = None,
    capability_id: str | None = None,
    require_mfa: bool = False,
    at: datetime | None = None,
) -> None:
    """Enforce membership role, subscription entitlement, and legal activation independently."""
    now = at or datetime.now(UTC)
    if allowed_roles is not None and auth.role not in allowed_roles:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role")
    if require_mfa and not auth.mfa_verified:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Step-up MFA required")

    sub = db.execute(
        select(SubscriptionRecord).where(
            SubscriptionRecord.tenant_id == str(auth.tenant_id),
            SubscriptionRecord.product == product.value,
        )
    ).scalar_one_or_none()
    if sub is None or sub.provider_status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"No active {product.value} subscription")
    if sub.access_until is not None and now >= _as_aware_utc(sub.access_until):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"{product.value} subscription expired")

    if capability_id is not None:
        cap = db.execute(
            select(CapabilityActivation).where(CapabilityActivation.capability_id == capability_id)
        ).scalar_one_or_none()
        if cap is None or cap.activation_status not in {"approved", "synthetic_only"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Capability {capability_id} is not legally activated",
            )
