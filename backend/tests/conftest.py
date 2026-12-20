"""Shared pytest fixtures for rate-limiter isolation and env-configured test credentials."""

from pathlib import Path

import pytest

from app.security import rate_limiter, reload_user_store


@pytest.fixture(autouse=True)
def _reset_security_for_tests(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    rate_limiter.reset()
    # Keep real workspace/_audit/envix.db untouched during tests
    monkeypatch.setenv("ENVIX_DB_PATH", str(tmp_path / "test_envix.db"))
    # Provide isolated test-only credentials via environment (never hardcoded in app code)
    monkeypatch.setenv("ENVIX_ADMIN_PASSWORD", "test-admin-secret-pw")
    monkeypatch.setenv("ENVIX_DEV_PASSWORD", "test-dev-secret-pw")
    monkeypatch.setenv("ENVIX_VIEWER_PASSWORD", "test-viewer-secret-pw")
    reload_user_store()
