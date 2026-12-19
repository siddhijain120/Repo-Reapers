"""Tests for R4: RBAC, JWT auth, scrypt hashing, rate limiting (429), sandbox isolation, and audit trail."""

import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest

from app import security
from app.main import app
from app.security import (
    create_access_token,
    hash_password,
    list_users_safe,
    rate_limiter,
    read_audit_events,
    verify_password,
)
from docker_manager import docker_runner, environment_builder
from docker_manager.environment_builder import _prepare_build_context


async def _req(
    method: str,
    path: str,
    *,
    token: str | None = None,
    json_body: dict | None = None,
) -> httpx.Response:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        return await client.request(method, path, headers=headers, json=json_body)


@pytest.fixture(autouse=True)
def _isolated_security_state(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    rate_limiter.reset()
    monkeypatch.setattr(security, "WORKSPACE_ROOT", tmp_path)
    monkeypatch.setattr(environment_builder, "WORKSPACE_ROOT", tmp_path)


def test_passwords_are_hashed_and_secrets_never_exposed() -> None:
    hashed = hash_password("my-secret-pass")
    assert hashed.startswith("scrypt$")
    assert "my-secret-pass" not in hashed
    assert verify_password("my-secret-pass", hashed) is True
    assert verify_password("wrong-pass", hashed) is False

    users = list_users_safe()
    for user in users:
        assert user["password_hashed"] is True
        assert "password_hash" not in user
        assert "password" not in user


def test_login_and_rbac_returns_403_for_wrong_role(tmp_path: Path) -> None:
    # Bad credentials -> 401
    bad_login = asyncio.run(
        _req("POST", "/api/auth/login", json_body={"username": "developer", "password": "wrong"})
    )
    assert bad_login.status_code == 401

    dev_login = asyncio.run(
        _req("POST", "/api/auth/login", json_body={"username": "developer", "password": "test-dev-secret-pw"})
    )
    admin_login = asyncio.run(
        _req("POST", "/api/auth/login", json_body={"username": "admin", "password": "test-admin-secret-pw"})
    )
    viewer_login = asyncio.run(
        _req("POST", "/api/auth/login", json_body={"username": "viewer", "password": "test-viewer-secret-pw"})
    )
    assert dev_login.status_code == 200
    assert admin_login.status_code == 200
    assert viewer_login.status_code == 200

    dev_token = dev_login.json()["access_token"]
    admin_token = admin_login.json()["access_token"]
    viewer_token = viewer_login.json()["access_token"]

    assert "password_hash" not in json.dumps(dev_login.json())

    # Tampered JWT -> 401
    tampered = asyncio.run(_req("GET", "/api/auth/me", token=dev_token + "tamper"))
    assert tampered.status_code == 401

    # Viewer cannot mutate or trigger analysis/docker -> 403
    for method, path, body in [
        ("POST", "/api/analyze", {"repo_url": "https://github.com/octocat/Hello-World"}),
        ("POST", "/api/prepare", {"run_id": "abcdef123456", "approved": False}),
        ("POST", "/api/execute", {"run_id": "abcdef123456", "command": "python app.py", "approved": False}),
        ("POST", "/api/ai/explain", {"run_id": "abcdef123456"}),
        ("GET", "/api/admin/audit", None),
        ("DELETE", "/api/admin/runs/abcdef123456", None),
    ]:
        res = asyncio.run(_req(method, path, token=viewer_token, json_body=body))
        assert res.status_code == 403, f"Expected 403 for viewer on {method} {path}, got {res.status_code}"

    # Developer can view sandbox policy and history, but gets 403 on admin endpoints
    assert asyncio.run(_req("GET", "/api/admin/sandbox-policy", token=dev_token)).status_code == 200
    assert asyncio.run(_req("GET", "/api/history", token=dev_token)).status_code == 200
    assert asyncio.run(_req("GET", "/api/admin/audit", token=dev_token)).status_code == 403
    assert asyncio.run(_req("GET", "/api/admin/users", token=dev_token)).status_code == 403
    assert asyncio.run(_req("DELETE", "/api/admin/runs/abcdef123456", token=dev_token)).status_code == 403

    # Admin can perform critical delete action and inspect audit trail
    run_dir = tmp_path / "abcdef123456"
    run_dir.mkdir()
    (run_dir / "analysis.json").write_text('{"repo_name": "a/b"}', encoding="utf-8")

    purge_res = asyncio.run(_req("DELETE", "/api/admin/runs/abcdef123456", token=admin_token))
    assert purge_res.status_code == 200
    assert purge_res.json()["deleted"] is True
    assert not run_dir.exists()

    audit_res = asyncio.run(_req("GET", "/api/admin/audit", token=admin_token))
    assert audit_res.status_code == 200
    actions = [e["action"] for e in audit_res.json()["events"]]
    outcomes = [e["outcome"] for e in audit_res.json()["events"]]
    assert "DELETE /api/admin/runs" in actions
    assert "denied_403" in outcomes


def test_rate_limiting_returns_429_and_records_audit() -> None:
    rate_limiter.set_limit("read", max_requests=2, window_seconds=60)
    dev_token = create_access_token("developer", "developer")

    r1 = asyncio.run(_req("GET", "/api/history", token=dev_token))
    r2 = asyncio.run(_req("GET", "/api/history", token=dev_token))
    r3 = asyncio.run(_req("GET", "/api/history", token=dev_token))

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert "Retry-After" in r3.headers

    events = read_audit_events(limit=10)
    assert any(e["outcome"] == "rate_limited_429" and e["status_code"] == 429 for e in events)


def test_register_creates_hashed_user_and_blocks_admin_self_signup() -> None:
    # Self-registering as admin must be rejected with 403
    admin_attempt = asyncio.run(
        _req(
            "POST",
            "/api/auth/register",
            json_body={
                "username": "sneaky",
                "password": "password123",
                "role": "admin",
            },
        )
    )
    assert admin_attempt.status_code == 403

    # Registering as developer works and issues a valid JWT
    reg_res = asyncio.run(
        _req(
            "POST",
            "/api/auth/register",
            json_body={
                "username": "prasanna",
                "password": "mypassword123",
                "display_name": "Prasanna",
                "role": "developer",
            },
        )
    )
    assert reg_res.status_code == 200
    reg_data = reg_res.json()
    assert reg_data["user"]["username"] == "prasanna"
    assert reg_data["user"]["role"] == "developer"
    assert "password_hash" not in json.dumps(reg_data)

    # Duplicate username -> 409
    dup_res = asyncio.run(
        _req(
            "POST",
            "/api/auth/register",
            json_body={
                "username": "prasanna",
                "password": "mypassword123",
                "role": "viewer",
            },
        )
    )
    assert dup_res.status_code == 409

    # New user can log in with their password and is still blocked from admin endpoints (403)
    login_res = asyncio.run(
        _req(
            "POST",
            "/api/auth/login",
            json_body={"username": "prasanna", "password": "mypassword123"},
        )
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    assert asyncio.run(_req("GET", "/api/admin/audit", token=token)).status_code == 403
    assert asyncio.run(_req("GET", "/api/history", token=token)).status_code == 200


def test_missing_env_credentials_have_no_fallback_passwords(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("ENVIX_ADMIN_PASSWORD", raising=False)
    monkeypatch.delenv("ENVIX_DEV_PASSWORD", raising=False)
    monkeypatch.delenv("ENVIX_VIEWER_PASSWORD", raising=False)
    store = security.reload_user_store()

    assert store == {}
    for uname, predictable_pw in (
        ("admin", "admin-pass-123"),
        ("developer", "dev-pass-123"),
        ("viewer", "viewer-pass-123"),
    ):
        res = asyncio.run(
            _req("POST", "/api/auth/login", json_body={"username": uname, "password": predictable_pw})
        )
        assert res.status_code == 401

    # Self-registering as reserved built-in usernames must also stay blocked
    for reserved in ("admin", "developer", "viewer"):
        reg = asyncio.run(
            _req(
                "POST",
                "/api/auth/register",
                json_body={"username": reserved, "password": "newpassword123", "role": "developer"},
            )
        )
        assert reg.status_code == 409


def test_sandbox_isolates_dotenv_no_host_mounts_and_resource_limits(tmp_path: Path) -> None:
    run_dir = tmp_path / "abcdef123456"
    repo_dir = run_dir / "repo"
    repo_dir.mkdir(parents=True)
    (repo_dir / "app.py").write_text("print('hi')\n", encoding="utf-8")
    (repo_dir / "requirements.txt").write_text("flask==3.0.0\n", encoding="utf-8")
    (repo_dir / ".env").write_text("GROQ_API_KEY=gsk_TopSecretKey123456\n", encoding="utf-8")
    (repo_dir / ".env.production").write_text("DB_PASS=supersecret\n", encoding="utf-8")
    (run_dir / "analysis.json").write_text(
        json.dumps({"run_id": "abcdef123456", "detected_config_files": ["requirements.txt"]}),
        encoding="utf-8",
    )

    # 1. Build context must exclude .env files so secrets never enter the container image
    build_ctx = run_dir / "build_context"
    _prepare_build_context(repo_dir, build_ctx, "python:3.11-slim")
    assert (build_ctx / "app" / "app.py").is_file()
    assert not (build_ctx / "app" / ".env").exists()
    assert not (build_ctx / "app" / ".env.production").exists()

    # 2. Both prepare and execute containers must enforce zero host mounts, zero env injection,
    #    no privileges, dropped capabilities, and CPU/memory/PID caps.
    captured_runs: list[dict] = []

    class _FakeContainer:
        id = "sha256:fake"
        short_id = "fake1234"

        def wait(self, timeout: int):
            return {"StatusCode": 0}

        def logs(self, stdout: bool = True, stderr: bool = True):
            return b"GROQ_API_KEY=gsk_LeakedInContainer1234\nok\n"

        def commit(self, repository: str, tag: str):
            return SimpleNamespace(id="sha256:img", short_id="img1234")

        def remove(self, force: bool = True):
            pass

    class _FakeDockerClient:
        def __init__(self):
            self.api = SimpleNamespace(build=lambda **kwargs: iter([{"stream": "Step 1/1 : FROM python:3.11-slim"}]))
            self.images = SimpleNamespace(get=lambda tag: SimpleNamespace(id="sha256:prep"))
            self.containers = SimpleNamespace(run=self._run)

        def _run(self, **kwargs):
            captured_runs.append(kwargs)
            return _FakeContainer()

        def ping(self):
            return True

        def close(self):
            pass

    with (
        patch.object(environment_builder.docker, "from_env", return_value=_FakeDockerClient()),
        patch.object(docker_runner.docker, "from_env", return_value=_FakeDockerClient()),
    ):
        prep = environment_builder.prepare_and_install_environment("abcdef123456", approved=True)
        exec_res = docker_runner.execute_in_container("abcdef123456", "python app.py", approved=True)

    assert len(captured_runs) == 2
    for call_kwargs in captured_runs:
        assert call_kwargs["privileged"] is False
        assert call_kwargs["volumes"] == {}
        assert call_kwargs["environment"] == {}
        assert call_kwargs["cap_drop"] == ["ALL"]
        assert call_kwargs["security_opt"] == ["no-new-privileges:true"]
        assert call_kwargs["mem_limit"]
        assert call_kwargs["nano_cpus"]
        assert call_kwargs["pids_limit"]

    # Runtime execution disables network
    assert captured_runs[1]["network_disabled"] is True
    # Secrets in container output must be redacted
    assert "gsk_LeakedInContainer1234" not in prep["logs"]
    assert "gsk_LeakedInContainer1234" not in exec_res["stdout"]
