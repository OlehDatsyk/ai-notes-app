"""
config.py
=========
Centralized application configuration using Pydantic Settings.

All configuration is loaded from environment variables (and a local .env
file during development). No secrets are ever hardcoded here.
"""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application-wide settings, populated from environment variables."""

    # ---- Application ----
    app_name: str = "AI Notes App"
    app_env: str = "development"
    # Off by default: with debug on, Starlette shows full tracebacks to
    # visitors. Local development turns it on through .env (see .env.example).
    debug: bool = False
    secret_key: str = "insecure-dev-secret-key"

    # ---- Database ----
    database_url: str = "sqlite:///./notes.db"

    # ---- OpenAI ----
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"

    # ---- CORS ----
    cors_origins: str = "http://localhost:8000,http://127.0.0.1:8000"

    # ---- Rate limiting ----
    rate_limit_per_minute: int = 60

    # ---- Logging ----
    log_level: str = "INFO"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        """Return CORS origins as a clean list of strings."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def ai_enabled(self) -> bool:
        """AI features are only enabled when an API key is configured."""
        return bool(self.openai_api_key and self.openai_api_key != "sk-your-openai-api-key-here")


@lru_cache
def get_settings() -> Settings:
    """
    Return a cached Settings instance.

    Using lru_cache ensures the .env file is parsed only once and the same
    Settings object is reused across the app (typical FastAPI pattern).
    """
    return Settings()


settings = get_settings()
