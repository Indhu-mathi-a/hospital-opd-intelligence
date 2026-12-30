from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Hospital OPD Intelligence"
    app_env: str = "development"
    debug: bool = False

    jwt_secret_key: str = "change-this-in-production-use-at-least-32-characters"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480

    cors_origins: str = (
        "http://localhost:5173,http://localhost:5174,http://localhost:5175,"
        "http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:5175"
    )

    google_spreadsheet_id: str = ""
    google_service_account_file: str = ""
    google_service_account_json: str = ""

    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Hospital OPD Intelligence"
    smtp_timeout_seconds: int = 15
    # HTTPS (port 443) transactional email transports for hosts blocking outbound SMTP (e.g. Render)
    resend_api_key: str = ""
    resend_from_email: str = ""
    brevo_api_key: str = ""
    email_webhook_url: str = ""
    email_webhook_secret: str = ""

    bootstrap_admin_name: str = "Hospital Administrator"
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        origins: List[str] = []
        for raw in self.cors_origins.split(","):
            origin = raw.strip().rstrip("/")
            if not origin:
                continue
            if origin not in origins:
                origins.append(origin)
            if self.app_env == "development":
                alias = None
                if origin.startswith("http://localhost:"):
                    alias = origin.replace("http://localhost:", "http://127.0.0.1:", 1)
                elif origin.startswith("http://127.0.0.1:"):
                    alias = origin.replace("http://127.0.0.1:", "http://localhost:", 1)
                if alias and alias not in origins:
                    origins.append(alias)
        return origins

    @field_validator("smtp_port")
    @classmethod
    def validate_smtp_port(cls, value: int) -> int:
        if value <= 0 or value > 65535:
            raise ValueError("smtp_port must be between 1 and 65535")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
