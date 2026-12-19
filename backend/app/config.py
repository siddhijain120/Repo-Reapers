"""Application configuration loaded from backend/.env."""

from dataclasses import dataclass
import os
from pathlib import Path
import secrets
from dotenv import load_dotenv

# Load backend/.env relative to this file so it works regardless of cwd
BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"
load_dotenv(dotenv_path=ENV_FILE)

_EPHEMERAL_JWT_SECRET = secrets.token_urlsafe(32)


def _parse_cors_origins(raw_origins: str) -> list[str]:
    """Split a comma-separated list of CORS origins into clean URLs."""
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for the Envix backend."""

    app_name: str = "Envix"
    team_name: str = "Repo Reapers"
    subtitle: str = "AI-Powered Developer Environment Recovery Platform"
    version: str = "0.1.0"
    environment: str = os.getenv("ENVIX_ENV", "development")
    cors_origins: tuple[str, ...] = tuple(
        _parse_cors_origins(
            os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    groq_api_key: str = os.getenv("GROQ_API_KEY", "").strip()
    groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
    jwt_secret: str = os.getenv("ENVIX_JWT_SECRET", "").strip() or _EPHEMERAL_JWT_SECRET
    jwt_ttl_minutes: int = int(os.getenv("ENVIX_JWT_TTL_MINUTES", "120"))
    rate_limit_heavy_per_min: int = int(os.getenv("ENVIX_RATE_LIMIT_HEAVY", "12"))
    rate_limit_read_per_min: int = int(os.getenv("ENVIX_RATE_LIMIT_READ", "60"))
    rate_limit_auth_per_min: int = int(os.getenv("ENVIX_RATE_LIMIT_AUTH", "10"))


settings = Settings()
