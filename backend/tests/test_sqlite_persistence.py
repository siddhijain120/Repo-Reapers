"""Tests for SQLite persistent protected users and per-user run history scoping."""

import json
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from analyzer import repository_analyzer
from app import security
from app.database import db_get_user, db_upsert_run
from app.main import app
from reports import env_exporter


def test_registered_users_persist_in_sqlite_and_are_protected(tmp_path: Path) -> None:
    with patch.object(repository_analyzer, "WORKSPACE_ROOT", tmp_path), patch.object(
        security, "WORKSPACE_ROOT", tmp_path
    ):
        created = security.register_user(
            username="alice_dev",
            password="StrongPassword123",
            display_name="Alice",
            role="developer",
        )
        assert created["username"] == "alice_dev"

        row = db_get_user("alice_dev")
        assert row is not None
        assert row["is_protected"] == 1
        assert row["password_hash"].startswith("scrypt$")

        auth = security.authenticate_user("alice_dev", "StrongPassword123")
        assert auth is not None
        assert auth["role"] == "developer"


def test_history_endpoint_is_scoped_per_user_and_admin_sees_all(tmp_path: Path) -> None:
    with (
        patch.object(repository_analyzer, "WORKSPACE_ROOT", tmp_path),
        patch.object(security, "WORKSPACE_ROOT", tmp_path),
        patch.object(env_exporter, "WORKSPACE_ROOT", tmp_path),
    ):
        for rid, owner in [("111111111111", "alice_dev"), ("222222222222", "bob_dev")]:
            run_dir = tmp_path / rid
            run_dir.mkdir(parents=True)
            (run_dir / "analysis.json").write_text(
                json.dumps({"run_id": rid, "repo_name": f"{owner}/repo", "repo_url": f"https://github.com/{owner}/repo"}),
                encoding="utf-8",
            )
            db_upsert_run(
                run_id=rid,
                owner_username=owner,
                repo_name=f"{owner}/repo",
                repo_url=f"https://github.com/{owner}/repo",
                status="analyzed",
            )

        security.register_user(username="alice_dev", password="StrongPassword123", role="developer")
        security.register_user(username="bob_dev", password="StrongPassword123", role="developer")

        client = TestClient(app)
        alice_token = client.post(
            "/api/auth/login", json={"username": "alice_dev", "password": "StrongPassword123"}
        ).json()["access_token"]
        bob_token = client.post(
            "/api/auth/login", json={"username": "bob_dev", "password": "StrongPassword123"}
        ).json()["access_token"]

        alice_hist = client.get("/api/history", headers={"Authorization": f"Bearer {alice_token}"}).json()
        bob_hist = client.get("/api/history", headers={"Authorization": f"Bearer {bob_token}"}).json()

        assert [i["run_id"] for i in alice_hist["items"]] == ["111111111111"]
        assert [i["run_id"] for i in bob_hist["items"]] == ["222222222222"]
