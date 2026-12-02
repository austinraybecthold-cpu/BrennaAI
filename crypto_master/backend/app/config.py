from decimal import Decimal
from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+asyncpg://brenna:localdev@localhost:5432/brenna"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret_key: str = Field(min_length=64)
    encryption_master_key: str = Field(min_length=64, max_length=64)
    environment: str = "development"
    frontend_origin: str = "http://localhost:3000"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_pro: str = ""
    stripe_price_desk: str = ""
    eth_rpc_url: str = ""
    openai_api_key: str = ""
    openai_model: str = ""
    openai_specialist_model: str = ""
    anthropic_api_key: str = ""
    anthropic_model: str = ""
    llm_context_bytes: int = Field(default=18000, ge=2000, le=50000)
    llm_input_usd_per_million: Decimal = Field(default=Decimal("0"), ge=0)
    llm_output_usd_per_million: Decimal = Field(default=Decimal("0"), ge=0)
    daily_user_token_cap: int = Field(default=100000, gt=0)
    daily_llm_budget_cents: int = Field(default=1000, gt=0)
    war_room_reservation_cents: int = Field(default=25, gt=0)

    @model_validator(mode="after")
    def validate_safety(self) -> "Settings":
        bytes.fromhex(self.encryption_master_key)
        if self.environment != "development":
            raise ValueError(
                "Production is blocked until Phase II review; this bundle is local Phase I"
            )
        if self.stripe_secret_key and not self.stripe_secret_key.startswith("sk_test_"):
            raise ValueError("Only Stripe test keys are permitted")
        return self


@lru_cache
def settings() -> Settings:
    return Settings()
