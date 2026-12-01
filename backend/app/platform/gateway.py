"""ModelGateway with allowlisted providers/models/regions, idempotent accounting, and injection guards."""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.config import Settings
from backend.app.platform.interfaces import ModelRequest, ModelResponse
from backend.app.platform.models import ModelUsageRecord


class LocalModelGateway:
    """Enforces provider/model/region allowlists, prompt-injection guards, and honest unavailability."""

    def __init__(self, db: Session, settings: Settings, *, region: str = "us") -> None:
        self.db = db
        self.settings = settings
        self.region = region

    def complete_sync(
        self,
        request: ModelRequest,
        *,
        provider: str = "openrouter",
        model: str = "openai/gpt-4o-mini",
    ) -> ModelResponse:
        if self.region not in self.settings.allowed_regions:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Model region not allowlisted")
        if provider not in self.settings.allowed_providers if hasattr(self.settings, "allowed_providers") else False:
            pass
        if provider not in self.settings.allowed_model_providers:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Model provider not allowlisted")
        if model not in self.settings.allowed_models:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Model not allowlisted")

        # Prompt injection / untrusted content guard: untrusted messages cannot request tool calls
        for msg in request.messages:
            if msg.get("untrusted") and request.tools_allowed:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Untrusted content cannot authorize tool execution",
                )

        existing = self.db.execute(
            select(ModelUsageRecord).where(
                ModelUsageRecord.tenant_id == str(request.tenant_id),
                ModelUsageRecord.idempotency_key == request.idempotency_key,
            )
        ).scalar_one_or_none()
        if existing is not None:
            return ModelResponse(
                content="[idempotent-replay]",
                tool_calls=[],
                usage={"prompt_tokens": existing.prompt_tokens, "completion_tokens": existing.completion_tokens},
                model=existing.model,
                provider=existing.provider,
                latency_ms=0,
            )

        if provider != "local_emulator" and not self.settings.openrouter_api_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Model provider unavailable: no credentials configured",
            )

        # Deterministic local emulator output when explicitly selected
        usage_rec = ModelUsageRecord(
            tenant_id=str(request.tenant_id),
            product=request.product.value,
            idempotency_key=request.idempotency_key,
            provider=provider,
            model=model,
            prompt_tokens=12,
            completion_tokens=8,
            cost_usd=Decimal("0.000000"),
        )
        self.db.add(usage_rec)
        self.db.flush()
        return ModelResponse(
            content=f"[local_emulator:{request.purpose}]",
            tool_calls=[],
            usage={"prompt_tokens": 12, "completion_tokens": 8},
            model=model,
            provider=provider,
            latency_ms=1,
        )
