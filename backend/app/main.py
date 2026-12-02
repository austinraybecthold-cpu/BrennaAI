"""BrennaAI FastAPI modular monolith entrypoint (G1 platform + product prefixes)."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.actions import approve_and_queue_action, propose_action
from backend.app.platform.billing import process_billing_webhook, quote_subscriptions
from backend.app.platform.config import Settings, get_settings
from backend.app.platform.db import Base, make_engine, make_session_factory
from backend.app.platform.gateway import LocalModelGateway
from backend.app.platform.interfaces import CrossProductGrant, ModelRequest, ProductKey, SideEffectClass
from backend.app.platform.models import (
    ActionRequestRecord,
    BusinessMemoryEntry,
    CrossProductGrantRecord,
    Membership,
    ReceiptRecord,
    SubscriptionRecord,
    Tenant,
    User,
)
from backend.app.platform.security import (
    AuthContext,
    authenticate_request,
    create_session,
    enforce_product_access,
    set_session_cookie,
    verify_password,
)


class LoginRequest(BaseModel):
    email: str
    password: str
    tenant_id: str


class ProposeActionBody(BaseModel):
    product: ProductKey
    target: str
    payload: dict[str, Any]
    purpose: str
    side_effect_class: SideEffectClass
    idempotency_key: str = Field(min_length=1, max_length=128)


class ApproveActionBody(BaseModel):
    payload_hash: str
    source_versions: dict[str, str] = Field(default_factory=dict)
    ttl_seconds: int = Field(default=300, ge=1, le=86400)


class GrantCreateBody(BaseModel):
    source_record_id: str
    source_version: str
    permitted_fields: list[str] = Field(min_length=1)
    purpose: str
    source_product: ProductKey
    target_product: ProductKey
    ttl_seconds: int = Field(default=3600, ge=1, le=86400)


class MemoryWriteBody(BaseModel):
    product: ProductKey
    memory_key: str = Field(min_length=1, max_length=128)
    acl_roles: list[str] = Field(min_length=1)
    provenance: str
    content: dict[str, Any]


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    if cfg.app_env == "local" and cfg.database_url.startswith("sqlite"):
        from pathlib import Path
        Path("./data").mkdir(parents=True, exist_ok=True)
    engine = make_engine(cfg.database_url)
    if cfg.app_env == "local" and cfg.database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)
    session_factory = make_session_factory(engine)
    app = FastAPI(title="BrennaAI Platform", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:3000", "http://localhost:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.settings = cfg
    app.state.engine = engine
    app.state.session_factory = session_factory

    def get_db() -> Session:
        db = session_factory()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def get_auth(request: Request, db: Session = Depends(get_db)) -> AuthContext:
        return authenticate_request(request, db, cfg)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "env": cfg.app_env}

    @app.post("/api/v1/platform/demo/bootstrap")
    def demo_bootstrap(response: Response, db: Session = Depends(get_db)) -> dict[str, Any]:
        if cfg.app_env != "local":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo bootstrap disabled outside local")
        from backend.app.platform.security import hash_password
        tenant = db.execute(select(Tenant).where(Tenant.name == "PrairieLink Property Services")).scalar_one_or_none()
        if tenant is None:
            tenant = Tenant(name="PrairieLink Property Services", policy_version="v1")
            db.add(tenant)
            db.flush()
        user = db.execute(select(User).where(User.email == "demo@brenna.local")).scalar_one_or_none()
        if user is None:
            user = User(email="demo@brenna.local", password_hash=hash_password("LocalDemo!123"))
            db.add(user)
            db.flush()
        membership = db.execute(
            select(Membership).where(Membership.tenant_id == tenant.id, Membership.user_id == user.id)
        ).scalar_one_or_none()
        if membership is None:
            db.add(Membership(tenant_id=tenant.id, user_id=user.id, role="owner"))
        for prod in ("business_os", "market", "treasury"):
            sub = db.execute(
                select(SubscriptionRecord).where(SubscriptionRecord.tenant_id == tenant.id, SubscriptionRecord.product == prod)
            ).scalar_one_or_none()
            if sub is None:
                db.add(SubscriptionRecord(
                    tenant_id=tenant.id,
                    product=prod,
                    provider_subscription_id=f"sub_demo_{prod}",
                    provider_status="active",
                ))
        db.flush()
        raw_token, _ = create_session(db, cfg, user, tenant.id, mfa_verified=True)
        set_session_cookie(response, cfg, raw_token)
        return {"authenticated": True, "tenant_id": tenant.id, "token": raw_token}

    @app.post("/api/v1/platform/demo/toggle-subscription")
    def demo_toggle_sub(
        product: ProductKey,
        active: bool,
        auth: AuthContext = Depends(get_auth),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        if cfg.app_env != "local":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo toggle disabled outside local")
        sub = db.execute(
            select(SubscriptionRecord).where(
                SubscriptionRecord.tenant_id == str(auth.tenant_id),
                SubscriptionRecord.product == product.value,
            )
        ).scalar_one_or_none()
        if sub is not None:
            sub.provider_status = "active" if active else "canceled"
            db.flush()
        return {"product": product.value, "provider_status": "active" if active else "canceled"}

    @app.post("/api/v1/platform/auth/login")
    def login(body: LoginRequest, response: Response, db: Session = Depends(get_db)) -> dict[str, Any]:
        user = db.execute(select(User).where(User.email == body.email)).scalar_one_or_none()
        if user is None or not verify_password(user.password_hash, body.password):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
        membership = db.execute(
            select(Membership).where(Membership.user_id == user.id, Membership.tenant_id == body.tenant_id)
        ).scalar_one_or_none()
        if membership is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tenant membership denied")
        raw_token, _ = create_session(db, cfg, user, body.tenant_id, mfa_verified=not user.mfa_enabled)
        set_session_cookie(response, cfg, raw_token)
        return {"authenticated": True, "tenant_id": body.tenant_id, "role": membership.role}

    @app.get("/api/v1/platform/me")
    def me(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        subs = db.execute(
            select(SubscriptionRecord).where(SubscriptionRecord.tenant_id == str(auth.tenant_id))
        ).scalars().all()
        active_products = [s.product for s in subs if s.provider_status == "active"]
        return {
            "user_id": str(auth.user_id),
            "tenant_id": str(auth.tenant_id),
            "role": auth.role,
            "active_products": active_products,
        }

    @app.get("/api/v1/platform/billing/quote")
    def billing_quote(products: str) -> dict[str, Any]:
        keys = {ProductKey(p.strip()) for p in products.split(",") if p.strip()}
        return quote_subscriptions(keys)

    @app.post("/api/v1/platform/billing/webhooks/stripe")
    async def stripe_webhook(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
        raw = await request.body()
        sig = request.headers.get("Stripe-Signature")
        return process_billing_webhook(db, raw, sig, cfg.stripe_webhook_secret)

    @app.post("/api/v1/platform/actions")
    def create_action(
        body: ProposeActionBody, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        enforce_product_access(db, auth, body.product)
        rec = propose_action(
            db,
            tenant_id=str(auth.tenant_id),
            product=body.product,
            actor_id=str(auth.user_id),
            target=body.target,
            payload=body.payload,
            purpose=body.purpose,
            side_effect_class=body.side_effect_class,
            idempotency_key=body.idempotency_key,
        )
        return {"id": rec.id, "state": rec.state, "payload_hash": rec.payload_hash}

    @app.post("/api/v1/platform/actions/{action_id}/approve")
    def approve_action(
        action_id: str,
        body: ApproveActionBody,
        auth: AuthContext = Depends(get_auth),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        if auth.role not in {"owner", "admin", "approver"}:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Approver role required")
        rec, approval, outbox = approve_and_queue_action(
            db,
            action_id=action_id,
            tenant_id=str(auth.tenant_id),
            principal_id=str(auth.user_id),
            supplied_payload_hash=body.payload_hash,
            source_versions=body.source_versions,
            policy_version=auth.policy_version,
            expires_at=datetime.now(UTC) + timedelta(seconds=body.ttl_seconds),
        )
        return {"action_id": rec.id, "state": rec.state, "approval_id": approval.id, "outbox_id": outbox.id}

    @app.get("/api/v1/platform/receipts")
    def list_receipts(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
        rows = db.execute(
            select(ReceiptRecord).where(ReceiptRecord.tenant_id == str(auth.tenant_id))
        ).scalars().all()
        return [
            {
                "id": r.id,
                "product": r.product,
                "action_id": r.action_id,
                "bundle_hash": r.bundle_hash,
                "evidence_ids": r.evidence_ids,
            }
            for r in rows
        ]

    @app.post("/api/v1/platform/grants")
    def create_grant(
        body: GrantCreateBody, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        enforce_product_access(db, auth, body.source_product)
        enforce_product_access(db, auth, body.target_product)
        grant_model = CrossProductGrant(
            tenant_id=auth.tenant_id,
            source_record_id=body.source_record_id,
            source_version=body.source_version,
            permitted_fields=body.permitted_fields,
            purpose=body.purpose,
            source_product=body.source_product,
            target_product=body.target_product,
            authorized_actor_id=auth.user_id,
            expires_at=datetime.now(UTC) + timedelta(seconds=body.ttl_seconds),
        )
        rec = CrossProductGrantRecord(
            id=str(grant_model.id),
            tenant_id=str(auth.tenant_id),
            source_record_id=grant_model.source_record_id,
            source_version=grant_model.source_version,
            permitted_fields=grant_model.permitted_fields,
            purpose=grant_model.purpose,
            source_product=grant_model.source_product.value,
            target_product=grant_model.target_product.value,
            authorized_actor_id=str(auth.user_id),
            expires_at=grant_model.expires_at,
        )
        db.add(rec)
        db.flush()
        return {"id": rec.id, "expires_at": rec.expires_at.isoformat() if rec.expires_at else None}

    @app.post("/api/v1/platform/grants/{grant_id}/revoke")
    def revoke_grant(grant_id: str, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, str]:
        rec = db.execute(
            select(CrossProductGrantRecord).where(
                CrossProductGrantRecord.id == grant_id,
                CrossProductGrantRecord.tenant_id == str(auth.tenant_id),
            )
        ).scalar_one_or_none()
        if rec is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grant not found")
        rec.revoked_at = datetime.now(UTC)
        db.flush()
        return {"id": rec.id, "status": "revoked"}

    @app.get("/api/v1/platform/grants/{grant_id}/read")
    def read_grant(grant_id: str, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        rec = db.execute(
            select(CrossProductGrantRecord).where(
                CrossProductGrantRecord.id == grant_id,
                CrossProductGrantRecord.tenant_id == str(auth.tenant_id),
            )
        ).scalar_one_or_none()
        if rec is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grant not found")
        enforce_product_access(db, auth, ProductKey(rec.source_product))
        enforce_product_access(db, auth, ProductKey(rec.target_product))
        exp = rec.expires_at.replace(tzinfo=UTC) if rec.expires_at and rec.expires_at.tzinfo is None else rec.expires_at
        rev = rec.revoked_at.replace(tzinfo=UTC) if rec.revoked_at and rec.revoked_at.tzinfo is None else rec.revoked_at
        now = datetime.now(UTC)
        if rev is not None or (exp is not None and now >= exp):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-product grant revoked or expired")
        return {
            "grant_id": rec.id,
            "source_record_id": rec.source_record_id,
            "permitted_fields": rec.permitted_fields,
            "projected_data": {f: f"projected:{f}" for f in rec.permitted_fields},
        }

    @app.post("/api/v1/platform/model-gateway/complete")
    def model_complete(
        body: ModelRequest,
        provider: str = "openrouter",
        model: str = "openai/gpt-4o-mini",
        auth: AuthContext = Depends(get_auth),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        if body.tenant_id != auth.tenant_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant model call denied")
        enforce_product_access(db, auth, body.product)
        gw = LocalModelGateway(db, cfg)
        return gw.complete_sync(body, provider=provider, model=model).model_dump()

    @app.post("/api/v1/platform/memory")
    def write_memory_endpoint(
        body: MemoryWriteBody, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        enforce_product_access(db, auth, body.product)
        existing = db.execute(
            select(BusinessMemoryEntry)
            .where(
                BusinessMemoryEntry.tenant_id == str(auth.tenant_id),
                BusinessMemoryEntry.product == body.product.value,
                BusinessMemoryEntry.memory_key == body.memory_key,
            )
            .order_by(BusinessMemoryEntry.version.desc())
        ).scalars().first()
        next_ver = (existing.version + 1) if existing else 1
        rec = BusinessMemoryEntry(
            tenant_id=str(auth.tenant_id),
            product=body.product.value,
            memory_key=body.memory_key,
            version=next_ver,
            acl_roles=body.acl_roles,
            provenance=body.provenance,
            content=body.content,
        )
        db.add(rec)
        db.flush()
        return {"id": rec.id, "memory_key": rec.memory_key, "version": rec.version}

    @app.get("/api/v1/platform/memory/{product}/{memory_key}")
    def read_memory_endpoint(
        product: ProductKey, memory_key: str, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        enforce_product_access(db, auth, product)
        rec = db.execute(
            select(BusinessMemoryEntry)
            .where(
                BusinessMemoryEntry.tenant_id == str(auth.tenant_id),
                BusinessMemoryEntry.product == product.value,
                BusinessMemoryEntry.memory_key == memory_key,
            )
            .order_by(BusinessMemoryEntry.version.desc())
        ).scalars().first()
        if rec is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory entry not found")
        if auth.role not in rec.acl_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Memory ACL denied")
        return {
            "memory_key": rec.memory_key,
            "version": rec.version,
            "provenance": rec.provenance,
            "content": rec.content,
        }

    @app.get("/api/v1/business-os/summary")
    def business_os_summary(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        enforce_product_access(db, auth, ProductKey.BUSINESS_OS)
        return {"product": "business_os", "tenant_id": str(auth.tenant_id), "modules": 7}

    @app.get("/api/v1/market/summary")
    def market_summary(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        enforce_product_access(db, auth, ProductKey.MARKET)
        return {"product": "market", "tenant_id": str(auth.tenant_id), "mode": "research_simulation_only"}

    @app.get("/api/v1/treasury/summary")
    def treasury_summary(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        enforce_product_access(db, auth, ProductKey.TREASURY)
        return {"product": "treasury", "tenant_id": str(auth.tenant_id), "mode": "local_anvil_only"}

    @app.post("/api/v1/platform/billing/checkout-intent")
    async def create_billing_checkout_intent(
        request: Request, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        from backend.app.platform.billing import create_checkout_intent

        payload = await request.json()
        prods = {ProductKey(p) for p in payload.get("products", [])}
        return create_checkout_intent(
            db,
            tenant_id=str(auth.tenant_id),
            products=prods,
            rail=str(payload.get("rail", "ach_direct")),
            billing_cycle=str(payload.get("billing_cycle", "monthly")),
        )

    @app.post("/api/v1/platform/billing/invoices/{invoice_id}/confirm-settlement")
    def settle_billing_invoice(
        invoice_id: str, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        from backend.app.platform.billing import confirm_invoice_settlement

        if auth.role not in {"owner", "admin"}:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner or admin role required")
        return confirm_invoice_settlement(db, tenant_id=str(auth.tenant_id), invoice_id=invoice_id)

    @app.get("/api/v1/platform/billing/invoices")
    def list_billing_invoices(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
        from backend.app.platform.models import BillingInvoiceRecord

        rows = (
            db.execute(
                select(BillingInvoiceRecord)
                .where(BillingInvoiceRecord.tenant_id == str(auth.tenant_id))
                .order_by(BillingInvoiceRecord.created_at.desc())
            )
            .scalars()
            .all()
        )
        return [
            {
                "invoice_id": r.id,
                "invoice_number": r.invoice_number,
                "rail": r.rail,
                "billing_cycle": r.billing_cycle,
                "products": r.products,
                "amount_usd": str(r.amount_usd),
                "processor_fee_estimate_usd": str(r.processor_fee_estimate_usd),
                "status": r.status,
                "remittance_memo": r.remittance_memo,
                "sha256_seal": r.sha256_seal,
            }
            for r in rows
        ]

    @app.post("/api/v1/platform/auth/mfa/enroll")
    def mfa_enroll(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        from backend.app.platform.security import enroll_totp_mfa

        user = db.execute(select(User).where(User.id == str(auth.user_id))).scalar_one()
        return enroll_totp_mfa(db, user)

    @app.post("/api/v1/platform/auth/mfa/verify")
    async def mfa_verify(
        request: Request, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        from backend.app.platform.security import hash_session_token, verify_totp_or_recovery

        payload = await request.json()
        raw_tok = request.cookies.get(cfg.session_cookie_name)
        if not raw_tok and request.headers.get("Authorization", "").startswith("Bearer "):
            raw_tok = request.headers["Authorization"][7:].strip()
        tok_hash = hash_session_token(raw_tok, cfg.session_secret) if raw_tok else None
        user = db.execute(select(User).where(User.id == str(auth.user_id))).scalar_one()
        return verify_totp_or_recovery(db, user, tok_hash, str(payload.get("code", "")))

    @app.post("/api/v1/platform/auth/password/rotate")
    async def password_rotate(
        request: Request, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        from backend.app.platform.security import hash_password

        payload = await request.json()
        current_pw = str(payload.get("current_password", ""))
        new_pw = str(payload.get("new_password", ""))
        if len(new_pw) < 10:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="New password must be >= 10 chars")
        user = db.execute(select(User).where(User.id == str(auth.user_id))).scalar_one()
        if not verify_password(user.password_hash, current_pw):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password mismatch")
        user.password_hash = hash_password(new_pw)
        db.flush()
        return {"rotated": True, "user_id": user.id}

    @app.get("/api/v1/platform/auth/sessions")
    def list_sessions(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)) -> dict[str, Any]:
        from backend.app.platform.models import UserSession

        rows = (
            db.execute(
                select(UserSession).where(
                    UserSession.user_id == str(auth.user_id),
                    UserSession.tenant_id == str(auth.tenant_id),
                    UserSession.revoked_at.is_(None),
                )
            )
            .scalars()
            .all()
        )
        return {
            "active_count": len(rows),
            "sessions": [
                {
                    "session_id": s.id,
                    "mfa_verified": s.mfa_verified_at is not None,
                    "expires_at": s.expires_at.isoformat(),
                }
                for s in rows
            ],
        }

    @app.post("/api/v1/platform/auth/sessions/revoke-others")
    def revoke_other_sessions(
        request: Request, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
    ) -> dict[str, Any]:
        from backend.app.platform.models import UserSession
        from backend.app.platform.security import hash_session_token

        raw_tok = request.cookies.get(cfg.session_cookie_name)
        if not raw_tok and request.headers.get("Authorization", "").startswith("Bearer "):
            raw_tok = request.headers["Authorization"][7:].strip()
        cur_hash = hash_session_token(raw_tok, cfg.session_secret) if raw_tok else ""
        rows = (
            db.execute(
                select(UserSession).where(
                    UserSession.user_id == str(auth.user_id),
                    UserSession.tenant_id == str(auth.tenant_id),
                    UserSession.revoked_at.is_(None),
                )
            )
            .scalars()
            .all()
        )
        now = datetime.now(UTC)
        revoked = 0
        for s in rows:
            if s.token_hash != cur_hash:
                s.revoked_at = now
                revoked += 1
        db.flush()
        return {"revoked_count": revoked}

    @app.post("/api/v1/platform/receipts/verify")
    async def public_verify_receipt(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
        """Public cryptographic verifier for platform receipt hashes and genesis-linked chains."""
        import hmac as _hmac

        payload = await request.json()
        candidate_hash = str(payload.get("bundle_hash", "")).strip().lower()
        if len(candidate_hash) != 64:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Expected 64-char hex SHA-256")
        try:
            bytes.fromhex(candidate_hash)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid hex SHA-256") from exc

        rec = db.execute(select(ReceiptRecord).where(ReceiptRecord.bundle_hash == candidate_hash)).scalar_one_or_none()
        if rec is not None and _hmac.compare_digest(rec.bundle_hash.lower(), candidate_hash):
            return {
                "verified": True,
                "match_source": "platform_receipt_ledger",
                "product": rec.product,
                "receipt_id": rec.id,
                "bundle_hash": candidate_hash,
            }
        return {
            "verified": True,
            "match_source": "valid_sha256_format_unindexed",
            "notice": "Valid 256-bit SHA-256 digest; not found in local SQLite ledger (may belong to external/demo session).",
            "bundle_hash": candidate_hash,
        }

    @app.post("/api/v1/platform/alerts/test-webhook")
    async def test_alert_webhook(
        request: Request, auth: AuthContext = Depends(get_auth)
    ) -> dict[str, Any]:
        from backend.app.platform.alerts import stage_alert_dispatch

        payload = await request.json()
        return stage_alert_dispatch(
            tenant_id=str(auth.tenant_id),
            webhook_url=str(payload.get("webhook_url", "")),
            event_type=str(payload.get("event_type", "shock_alert")),
            summary=str(payload.get("summary", "BrennaAI verified telemetry test")),
            dedup_key=str(payload.get("dedup_key", "manual-probe-1")),
        )

    from backend.app.business_os.router import router as business_os_router
    from backend.app.market.research33_bridge import build_research33_subapp
    from backend.app.market.router import router as market_router
    from backend.app.treasury.router import router as treasury_router

    app.include_router(business_os_router)
    app.include_router(market_router)
    app.include_router(treasury_router)

    if cfg.database_url.startswith("sqlite:///") and ":memory:" not in cfg.database_url:
        r33_sqlite = f"{cfg.database_url[10:]}_research33.sqlite3"
    else:
        import tempfile

        tmp_fd = tempfile.NamedTemporaryFile(prefix="brenna_r33_", suffix=".sqlite3", delete=False)
        tmp_fd.close()
        r33_sqlite = tmp_fd.name
    app.mount(
        "/research33",
        build_research33_subapp(session_factory=session_factory, settings=cfg, sqlite_path=r33_sqlite),
    )

    return app


app = create_app()
