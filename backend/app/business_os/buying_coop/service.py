"""OS6 Buying Cooperative: offers, opt-ins, decline, reversal, and strictly private tenant views."""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status


class BuyingCooperativeService:
    """Manages supplier offers and tenant commitments without exposing competitor data."""

    def __init__(self) -> None:
        self.offers: dict[str, dict[str, Any]] = {}
        self.commitments: list[dict[str, Any]] = []

    def load_offers(self, offers: list[dict[str, Any]]) -> None:
        for o in offers:
            self.offers[o["offer_id"]] = dict(o)

    def opt_in(self, *, tenant_id: str, commitment_id: str, offer_id: str, units: int) -> dict[str, Any]:
        if offer_id not in self.offers or units <= 0:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid offer or units")
        rec = {
            "commitment_id": commitment_id,
            "tenant_id": tenant_id,
            "offer_id": offer_id,
            "units": units,
            "status": "active",
            "own_unit_price_usd": self.offers[offer_id]["unit_price_usd"],
        }
        self.commitments.append(rec)
        return self.private_view(tenant_id)

    def decline(self, *, tenant_id: str, offer_id: str) -> dict[str, Any]:
        if offer_id not in self.offers:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offer not found")
        self.commitments.append({
            "commitment_id": f"decline-{tenant_id}-{offer_id}",
            "tenant_id": tenant_id,
            "offer_id": offer_id,
            "units": 0,
            "status": "declined",
        })
        return self.private_view(tenant_id)

    def reverse(self, *, tenant_id: str, commitment_id: str) -> dict[str, Any]:
        for c in self.commitments:
            if c["commitment_id"] == commitment_id and c["tenant_id"] == tenant_id and c["status"] == "active":
                c["status"] = "reversed"
                c["units"] = 0
                return self.private_view(tenant_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active commitment not found")

    def offer_pool_status(self, offer_id: str) -> dict[str, Any]:
        """Internal/operator aggregate threshold check (never returned to tenant private view)."""
        offer = self.offers[offer_id]
        active_units = sum(c["units"] for c in self.commitments if c["offer_id"] == offer_id and c["status"] == "active")
        return {
            "offer_id": offer_id,
            "active_units": active_units,
            "threshold_met": active_units >= offer["min_pool_units"],
        }

    def private_view(self, tenant_id: str) -> dict[str, Any]:
        """Return ONLY this tenant's own commitments/prices; never expose other tenants or pool counts."""
        own = []
        for c in self.commitments:
            if c["tenant_id"] == tenant_id:
                item: dict[str, Any] = {
                    "offer_id": c["offer_id"],
                    "status": c["status"],
                    "own_units": c["units"],
                }
                if c["status"] == "active" and "own_unit_price_usd" in c:
                    item["own_unit_price_usd"] = c["own_unit_price_usd"]
                own.append(item)
        return {"tenant_id": tenant_id, "commitments": own}
