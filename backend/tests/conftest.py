"""Shared pytest fixtures to keep rate-limiter state isolated across test files."""

import pytest

from app.security import rate_limiter


@pytest.fixture(autouse=True)
def _reset_rate_limiter_per_test() -> None:
    rate_limiter.reset()
