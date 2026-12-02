from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text

from .config import settings
from .db import rows, transaction

TIERS = {
    "observer": {"price_usd": 0, "daily_debates": 1},
    "pro": {"price_usd": 79, "daily_debates": 15},
    "desk": {"price_usd": 199, "daily_debates": 60},
}


def effective_tier(status: str, tier: str, grace_until: datetime | None, now: datetime) -> str:
    if status in ("active", "trialing"):
        return tier
    if status == "past_due" and grace_until is not None and grace_until > now:
        return tier
    return "observer"


async def webhook(body: bytes, signature: str) -> dict[str, str]:
    import stripe

    config = settings()
    if not config.stripe_webhook_secret:
        raise HTTPException(503, "Stripe test webhooks not configured")
    try:
        event = stripe.Webhook.construct_event(body, signature, config.stripe_webhook_secret)
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise HTTPException(400, "Invalid Stripe signature") from exc
    if event.get("livemode"):
        raise HTTPException(403, "Live billing is blocked in Phase I")
    obj = event["data"]["object"]
    customer = obj.get("customer")
    async with transaction() as db:
        # Customer row lock serializes lifecycle transitions, while event PK deduplicates retries.
        user = await rows(
            db, "SELECT * FROM users WHERE stripe_customer_id=:c FOR UPDATE", {"c": customer}
        )
        exists = await rows(
            db, "SELECT 1 FROM webhook_events WHERE event_id=:id", {"id": event["id"]}
        )
        if exists:
            return {"status": "duplicate"}
        if user:
            account = user[0]
            created = int(event["created"])
            kind = event["type"]
            if created > account["billing_event_at"]:
                tier = account["tier"]
                state = account["subscription_status"]
                grace = account["grace_until"]
                if kind in ("customer.subscription.created", "customer.subscription.updated"):
                    price = obj["items"]["data"][0]["price"]["id"]
                    tier = (
                        "desk"
                        if price == config.stripe_price_desk
                        else "pro"
                        if price == config.stripe_price_pro
                        else "observer"
                    )
                    state = obj["status"]
                    if state in ("active", "trialing"):
                        grace = None
                elif kind == "invoice.payment_failed":
                    state = "past_due"
                    # Repeated failures must not extend the original seven-day deadline.
                    grace = grace or datetime.fromtimestamp(created, UTC) + timedelta(days=7)
                elif kind == "customer.subscription.deleted":
                    tier, state, grace = "observer", "canceled", None
                await db.execute(
                    text(
                        "UPDATE users SET tier=:t,subscription_status=:s,grace_until=:g,billing_event_at=:at WHERE user_id=:id"
                    ),
                    {"t": tier, "s": state, "g": grace, "at": created, "id": account["user_id"]},
                )
        await db.execute(
            text(
                "INSERT INTO webhook_events(event_id,event_type) VALUES(:id,:kind) ON CONFLICT DO NOTHING"
            ),
            {"id": event["id"], "kind": event["type"]},
        )
    return {"status": "processed"}


async def checkout(user: dict[str, Any], tier: str) -> str:
    import stripe

    config = settings()
    prices = {"pro": config.stripe_price_pro, "desk": config.stripe_price_desk}
    if tier not in prices or not prices[tier] or not config.stripe_secret_key:
        raise HTTPException(503, "Stripe test prices and key required")
    stripe.api_key = config.stripe_secret_key
    # Async SDK call avoids blocking the API worker.
    customer = user["stripe_customer_id"]
    if not customer:
        made = await stripe.Customer.create_async(
            email=user["email"],
            metadata={"user_id": str(user["user_id"])},
            idempotency_key="customer-" + str(user["user_id"]),
        )
        customer = made.id
        async with transaction() as db:
            await db.execute(
                text("UPDATE users SET stripe_customer_id=:c WHERE user_id=:id"),
                {"c": customer, "id": user["user_id"]},
            )
    session = await stripe.checkout.Session.create_async(
        customer=customer,
        mode="subscription",
        line_items=[{"price": prices[tier], "quantity": 1}],
        success_url=config.frontend_origin + "/dashboard?billing=success",
        cancel_url=config.frontend_origin + "/pricing",
        client_reference_id=str(user["user_id"]),
    )
    return str(session.url)
