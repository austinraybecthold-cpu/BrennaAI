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
    UserMfaRecord,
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


def compute_totp_code(secret_b32: str, *, for_time: datetime | None = None, step_seconds: int = 30) -> str:
    """Pure-Python RFC 6238 6-digit TOTP generator (HMAC-SHA1, 30-second window)."""
    import base64
    import struct

    ts = int((for_time or datetime.now(UTC)).timestamp())
    counter = ts // step_seconds
    padded = secret_b32.upper() + "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode(padded.encode("ascii"))
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code_int:06d}"


def enroll_totp_mfa(db: Session, user: User) -> dict[str, object]:
    """Generate Base32 TOTP secret, otpauth URI, and 8 single-use recovery codes."""
    import base64

    secret_b32 = base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")
    recovery_codes = [f"BRNA-{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}" for _ in range(8)]
    code_hashes = [hashlib.sha256(c.encode("utf-8")).hexdigest() for c in recovery_codes]

    rec = db.execute(select(UserMfaRecord).where(UserMfaRecord.user_id == user.id)).scalar_one_or_none()
    if rec is None:
        rec = UserMfaRecord(user_id=user.id, totp_secret=secret_b32, recovery_code_hashes=code_hashes)
        db.add(rec)
    else:
        rec.totp_secret = secret_b32
        rec.recovery_code_hashes = code_hashes
        rec.verified_at = None
    db.flush()
    uri = f"otpauth://totp/BrennaAI:{user.email}?secret={secret_b32}&issuer=BrennaAI"
    return {
        "totp_secret": secret_b32,
        "otpauth_uri": uri,
        "recovery_codes": recovery_codes,
        "current_demo_code": compute_totp_code(secret_b32),
    }


def verify_totp_or_recovery(db: Session, user: User, session_token_hash: str | None, code: str) -> dict[str, object]:
    """Verify 6-digit TOTP (allowing +/- 1 window drift) or consume one single-use recovery code."""
    rec = db.execute(select(UserMfaRecord).where(UserMfaRecord.user_id == user.id)).scalar_one_or_none()
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="MFA not enrolled for user")

    cleaned = code.strip().upper()
    now = datetime.now(UTC)
    matched_method: str | None = None

    valid_totps = {
        compute_totp_code(rec.totp_secret, for_time=now + timedelta(seconds=delta))
        for delta in (-30, 0, 30)
    }
    if cleaned in valid_totps:
        matched_method = "totp"
    else:
        cand_hash = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()
        if cand_hash in rec.recovery_code_hashes:
            rec.recovery_code_hashes = [h for h in rec.recovery_code_hashes if h != cand_hash]
            matched_method = "recovery_code"

    if matched_method is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP or recovery code")

    user.mfa_enabled = True
    rec.verified_at = now
    if session_token_hash:
        sess = db.execute(select(UserSession).where(UserSession.token_hash == session_token_hash)).scalar_one_or_none()
        if sess is not None:
            sess.mfa_verified_at = now
    db.flush()
    return {
        "mfa_verified": True,
        "method": matched_method,
        "remaining_recovery_codes": len(rec.recovery_code_hashes),
    }
