"""Three-product Stripe test-mode billing adapter with signature verification and reconciliation."""
from __future__ import annotations

import hashlib
import hmac
import json
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.interfaces import ProductKey
from backend.app.platform.models import BillingWebhookEvent, SubscriptionRecord

PRODUCT_PRICES_USD: dict[ProductKey, Decimal] = {
    ProductKey.MARKET: Decimal("149.00"),
    ProductKey.TREASURY: Decimal("299.00"),
    ProductKey.BUSINESS_OS: Decimal("349.00"),
}
ALL_THREE_DISCOUNT_RATE = Decimal("0.10")


def quote_subscriptions(products: set[ProductKey]) -> dict[str, Any]:
    """Calculate independent invoices per product with optional 10% all-three test discount."""
    ordered = sorted(products, key=lambda p: p.value)
    discount_applies = len(products) == 3
    invoices = []
    total = Decimal("0.00")
    for p in ordered:
        base = PRODUCT_PRICES_USD[p]
        discount = (base * ALL_THREE_DISCOUNT_RATE).quantize(Decimal("0.01")) if discount_applies else Decimal("0.00")
        net = base - discount
        total += net
        invoices.append({
            "product": p.value,
            "base_usd": str(base),
            "discount_usd": str(discount),
            "net_usd": str(net),
            "separate_invoice": True,
        })
    return {"invoices": invoices, "total_usd": str(total), "all_three_discount_applied": discount_applies}


def sign_test_webhook(payload_bytes: bytes, secret: str, timestamp: int) -> str:
    signed_payload = f"{timestamp}.{payload_bytes.decode('utf-8')}".encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={sig}"


def verify_webhook_signature(payload_bytes: bytes, sig_header: str | None, secret: str) -> None:
    if not sig_header:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing webhook signature")
    parts = dict(item.split("=", 1) for item in sig_header.split(",") if "=" in item)
    ts = parts.get("t")
    v1 = parts.get("v1")
    if not ts or not v1:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed webhook signature")
    expected = hmac.new(
        secret.encode("utf-8"), f"{ts}.{payload_bytes.decode('utf-8')}".encode("utf-8"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected, v1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook signature")


def process_billing_webhook(db: Session, payload_bytes: bytes, sig_header: str | None, secret: str) -> dict[str, Any]:
    verify_webhook_signature(payload_bytes, sig_header, secret)
    event = json.loads(payload_bytes.decode("utf-8"))
    event_id = str(event["id"])
    event_type = str(event["type"])
    event_created = datetime.fromtimestamp(int(event["created"]), tz=UTC)
    digest = hashlib.sha256(payload_bytes).hexdigest()

    existing = db.execute(
        select(BillingWebhookEvent).where(BillingWebhookEvent.event_id == event_id)
    ).scalar_one_or_none()
    if existing is not None:
        return {"status": "duplicate_ignored", "event_id": event_id}

    data = event["data"]
    tenant_id = str(data["tenant_id"])
    product = ProductKey(data["product"]).value
    provider_sub_id = str(data["provider_subscription_id"])
    provider_status = str(data["provider_status"])
    access_until = datetime.fromisoformat(data["access_until"]) if data.get("access_until") else None
    invoice_id = data.get("provider_invoice_id")

    sub = db.execute(
        select(SubscriptionRecord).where(
            SubscriptionRecord.tenant_id == tenant_id,
            SubscriptionRecord.product == product,
        )
    ).scalar_one_or_none()

    db.add(BillingWebhookEvent(
        event_id=event_id,
        event_type=event_type,
        event_created_at=event_created,
        payload_digest=digest,
    ))

    if sub is not None and sub.last_event_at is not None:
        last_at = sub.last_event_at if sub.last_event_at.tzinfo else sub.last_event_at.replace(tzinfo=UTC)
        if event_created < last_at:
            db.flush()
            return {"status": "stale_event_ignored", "event_id": event_id}

    now = datetime.now(UTC)
    if sub is None:
        sub = SubscriptionRecord(
            tenant_id=tenant_id,
            product=product,
            provider_subscription_id=provider_sub_id,
            provider_invoice_id=invoice_id,
            provider_status=provider_status,
            access_until=access_until,
            last_event_at=event_created,
            last_reconciled_at=now,
        )
        db.add(sub)
    else:
        sub.provider_subscription_id = provider_sub_id
        sub.provider_invoice_id = invoice_id or sub.provider_invoice_id
        sub.provider_status = provider_status
        sub.access_until = access_until
        sub.last_event_at = event_created
        sub.last_reconciled_at = now
        sub.version += 1

    db.flush()
    return {"status": "applied", "event_id": event_id, "product": product, "provider_status": provider_status}
