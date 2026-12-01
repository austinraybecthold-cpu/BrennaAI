"""Platform configuration loaded from environment variables with safe local defaults."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    app_env: str = os.getenv("APP_ENV", "local")
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./data/brenna_local.db")
    storage_backend: str = os.getenv("STORAGE_BACKEND", "local")
    local_storage_path: Path = Path(os.getenv("LOCAL_STORAGE_PATH", "./data/storage"))
    mail_backend: str = os.getenv("MAIL_BACKEND", "local_capture")
    stripe_secret_key: str = os.getenv("STRIPE_SECRET_KEY", "")
    stripe_webhook_secret: str = os.getenv("STRIPE_WEBHOOK_SECRET", "whsec_local_test_only")
    openrouter_api_key: str = os.getenv("OPENROUTER_API_KEY", "")
    session_secret: str = os.getenv("PLATFORM_SESSION_SECRET", "local-dev-session-secret-change-in-prod")
    session_cookie_name: str = "brenna_session"
    allowed_model_providers: tuple[str, ...] = ("openrouter", "local_emulator")
    allowed_models: tuple[str, ...] = ("openai/gpt-4o-mini", "google/gemini-2.5-flash", "local-deterministic")
    allowed_regions: tuple[str, ...] = ("us", "eu")


def get_settings() -> Settings:
    return Settings()
