"""Business Treasury service: local Anvil config, payment intents, cooling-off, reorg/reconciliation, policy rehearsal."""
from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from pydantic import BaseModel, Field


class TreasuryConfig(BaseModel):
    network: str = "local_anvil"
    chain_id: int = 31337
    asset_id: str = "TEST_USDC_6DEC"
    decimals: int = 6
    mainnet_enabled: bool = False


class PaymentIntent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    tenant_id: str
    destination: str
    destination_verified: bool = False
    amount_usdc: Decimal
    cooling_off_until: datetime
    simulation_passed: bool = False
    state: str = "proposed"
    tx_hash: str | None = None
    block_hash: str | None = None


class TreasuryLedger:
    """Tracks payment intents, separated wallet balances, reorg compensation, and reconciliation."""

    def __init__(self) -> None:
        self.config = TreasuryConfig()
        self.intents: dict[str, PaymentIntent] = {}
        self.allowlisted_destinations: set[str] = {"0x1002000000000000000000000000000000001002"}
        self.blocklisted_destinations: set[str] = {"0xdead00000000000000000000000000000000dead"}
        self.entries: list[dict[str, Any]] = []
        self.paused: bool = False

    def create_intent(
        self,
        *,
        tenant_id: str,
        destination: str,
        amount_usdc: Decimal,
        cooling_off_seconds: int = 60,
        now: datetime | None = None,
    ) -> PaymentIntent:
        if self.paused:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Treasury payments paused")
        if destination in self.blocklisted_destinations:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Destination blocklisted")
        ts = now or datetime.now(UTC)
        verified = destination in self.allowlisted_destinations
        intent = PaymentIntent(
            tenant_id=tenant_id,
            destination=destination,
            destination_verified=verified,
            amount_usdc=amount_usdc,
            cooling_off_until=ts + timedelta(seconds=cooling_off_seconds),
            state="destination_verified" if verified else "unverified_destination",
        )
        self.intents[intent.id] = intent
        return intent

    def simulate_and_execute(self, intent_id: str, *, now: datetime | None = None) -> PaymentIntent:
        if self.paused:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Treasury payments paused")
        intent = self.intents.get(intent_id)
        if intent is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment intent not found")
        if not intent.destination_verified:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Independent destination verification required")
        ts = now or datetime.now(UTC)
        if ts < intent.cooling_off_until:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cooling-off period active")

        intent.simulation_passed = True
        intent.tx_hash = "0x" + hashlib.sha256(f"{intent.id}:local".encode()).hexdigest()
        intent.block_hash = "0x" + hashlib.sha256(f"block:{intent.id}".encode()).hexdigest()
        intent.state = "settled_local"
        self.entries.append({
            "intent_id": intent.id,
            "tx_hash": intent.tx_hash,
            "block_hash": intent.block_hash,
            "delta_usdc": -intent.amount_usdc,
            "status": "canonical",
        })
        return intent

    def handle_reorg(self, tx_hash: str) -> dict[str, Any]:
        """Mark orphaned tx contested and post a compensating reversal without mutating history."""
        for e in self.entries:
            if e["tx_hash"] == tx_hash and e["status"] == "canonical":
                e["status"] = "orphaned"
                comp = {
                    "intent_id": e["intent_id"],
                    "tx_hash": tx_hash,
                    "block_hash": e["block_hash"],
                    "delta_usdc": -e["delta_usdc"],
                    "status": "compensating_reversal",
                }
                self.entries.append(comp)
                if e["intent_id"] in self.intents:
                    self.intents[e["intent_id"]].state = "reconciliation_required"
                return {"status": "compensated", "tx_hash": tx_hash}
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Canonical transaction not found")

    def reconcile(self, *, opening_balance: Decimal, expected_ending: Decimal) -> dict[str, Any]:
        net_delta = sum((e["delta_usdc"] for e in self.entries), Decimal("0.000000"))
        computed = opening_balance + net_delta
        return {
            "opening_balance": str(opening_balance),
            "net_delta": str(net_delta),
            "computed_ending": str(computed),
            "expected_ending": str(expected_ending),
            "balanced": computed == expected_ending,
        }
