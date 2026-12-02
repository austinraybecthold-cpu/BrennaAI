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
from backend.app.platform.models import BillingInvoiceRecord, BillingWebhookEvent, SubscriptionRecord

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


SUPPORTED_RAILS = {"ach_direct", "btcpay_self_hosted", "stripe_card"}
ANNUAL_PREPAY_DISCOUNT_RATE = Decimal("0.15")


def create_checkout_intent(
    db: Session,
    *,
    tenant_id: str,
    products: set[ProductKey],
    rail: str = "ach_direct",
    billing_cycle: str = "monthly",
) -> dict[str, Any]:
    """Generate a compliant zero-fee Direct ACH, Self-Hosted BTCPay, or Stripe checkout invoice."""
    if not products:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Select at least one product")
    if rail not in SUPPORTED_RAILS:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"Unsupported payment rail: {rail}")
    if billing_cycle not in {"monthly", "annual"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid billing_cycle")

    quote = quote_subscriptions(products)
    monthly_total = Decimal(quote["total_usd"])
    if billing_cycle == "annual":
        gross_annual = monthly_total * Decimal("12")
        amount = (gross_annual * (Decimal("1") - ANNUAL_PREPAY_DISCOUNT_RATE)).quantize(Decimal("0.01"))
    else:
        amount = monthly_total

    if rail == "ach_direct":
        fee_est = Decimal("0.00")
    elif rail == "btcpay_self_hosted":
        fee_est = Decimal("0.00")
    else:
        fee_est = (amount * Decimal("0.029") + Decimal("0.30")).quantize(Decimal("0.01"))

    now = datetime.now(UTC)
    existing_count = db.query(BillingInvoiceRecord).filter(BillingInvoiceRecord.tenant_id == tenant_id).count()
    inv_num = f"BRNA-{now.year}-{existing_count + 1001:04d}"
    memo = f"MEMO-{inv_num}-{tenant_id[:8].upper()}"
    ordered_prods = [p.value for p in sorted(products, key=lambda x: x.value)]

    if rail == "ach_direct":
        instructions: dict[str, Any] = {
            "method_label": "Direct B2B ACH / Same-Day Wire ($0.00 Processor Fee)",
            "beneficiary": "BrennaAI Operations LLC (Pending Entity Activation)",
            "bank_env_vars": "Configure BRENNA_ACH_ROUTING & BRENNA_ACH_ACCOUNT post-Mercury setup",
            "required_remittance_memo": memo,
            "compliance_note": "100% free & compliant B2B software invoice; zero card-network intermediary fees.",
        }
    elif rail == "btcpay_self_hosted":
        instructions = {
            "method_label": "Self-Hosted BTCPay Server (0% Processor Fee · Non-Custodial)",
            "supported_rails": ["USDC (Ethereum / Base)", "BTC On-Chain", "BTC Lightning"],
            "btcpay_invoice_ref": f"btcpay_{inv_num.lower()}",
            "required_remittance_memo": memo,
            "compliance_note": "Settles directly to LLC non-custodial wallet on Brian's Linux host; record cost basis.",
        }
    else:
        instructions = {
            "method_label": "Stripe Billing Checkout (2.9% + $0.30 per card)",
            "checkout_session_ref": f"cs_test_{inv_num.lower()}",
            "webhook_endpoint": "/api/v1/platform/billing/webhooks/stripe",
            "compliance_note": "Disclosed transparently as non-custodial B2B analytics & workflow SaaS.",
        }

    seal_payload = f"{inv_num}:{tenant_id}:{rail}:{billing_cycle}:{','.join(ordered_prods)}:{amount}"
    sha_seal = hashlib.sha256(seal_payload.encode("utf-8")).hexdigest()

    rec = BillingInvoiceRecord(
        invoice_number=inv_num,
        tenant_id=tenant_id,
        rail=rail,
        billing_cycle=billing_cycle,
        products=ordered_prods,
        amount_usd=amount,
        processor_fee_estimate_usd=fee_est,
        status="pending_remittance",
        remittance_memo=memo,
        instructions=instructions,
        sha256_seal=sha_seal,
    )
    db.add(rec)
    db.flush()
    return {
        "invoice_id": rec.id,
        "invoice_number": rec.invoice_number,
        "rail": rec.rail,
        "billing_cycle": rec.billing_cycle,
        "products": rec.products,
        "amount_usd": str(rec.amount_usd),
        "processor_fee_estimate_usd": str(rec.processor_fee_estimate_usd),
        "status": rec.status,
        "remittance_memo": rec.remittance_memo,
        "instructions": rec.instructions,
        "sha256_seal": rec.sha256_seal,
    }


def confirm_invoice_settlement(db: Session, *, tenant_id: str, invoice_id: str) -> dict[str, Any]:
    """Confirm cleared ACH wire / verified BTCPay or Stripe settlement and activate entitlements."""
    from datetime import timedelta

    rec = db.execute(
        select(BillingInvoiceRecord).where(
            BillingInvoiceRecord.id == invoice_id,
            BillingInvoiceRecord.tenant_id == tenant_id,
        )
    ).scalar_one_or_none()
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    now = datetime.now(UTC)
    rec.status = "settled_active"
    rec.settled_at = now
    days = 365 if rec.billing_cycle == "annual" else 31
    until = now + timedelta(days=days)

    for prod in rec.products:
        sub = db.execute(
            select(SubscriptionRecord).where(
                SubscriptionRecord.tenant_id == tenant_id,
                SubscriptionRecord.product == prod,
            )
        ).scalar_one_or_none()
        if sub is None:
            db.add(
                SubscriptionRecord(
                    tenant_id=tenant_id,
                    product=prod,
                    provider_subscription_id=f"{rec.rail}_{rec.invoice_number}",
                    provider_invoice_id=rec.invoice_number,
                    provider_status="active",
                    access_until=until,
                    last_event_at=now,
                    last_reconciled_at=now,
                )
            )
        else:
            sub.provider_subscription_id = f"{rec.rail}_{rec.invoice_number}"
            sub.provider_invoice_id = rec.invoice_number
            sub.provider_status = "active"
            sub.access_until = until
            sub.last_event_at = now
            sub.last_reconciled_at = now
            sub.version += 1

    db.flush()
    return {
        "invoice_id": rec.id,
        "invoice_number": rec.invoice_number,
        "rail": rec.rail,
        "status": rec.status,
        "activated_products": rec.products,
        "access_until": until.isoformat(),
        "sha256_seal": rec.sha256_seal,
    }
