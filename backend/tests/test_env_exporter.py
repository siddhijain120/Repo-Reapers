"""Tests for R3 reproducible environment export, Codespaces/DevContainer spec, history, and badges."""

import asyncio
import io
import json
from pathlib import Path
from unittest.mock import patch
import zipfile

import httpx
import pytest

from ai import recovery_orchestrator
from app.main import app
from app.security import create_access_token
from docker_manager import environment_builder
from docker_manager.environment_builder import WorkspaceNotFoundError
from reports import env_exporter
from reports.env_exporter import (
    build_reproducible_export_zip,
    build_status_badge_svg,
    export_environment,
    list_repo_history,
)


async def _get(path: str) -> httpx.Response:
    token = create_access_token("developer", "developer")
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        return await client.get(path, headers={"Authorization": f"Bearer {token}"})


async def _post(path: str, json_body: dict | None = None) -> httpx.Response:
    token = create_access_token("developer", "developer")
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        return await client.post(
            path, json=json_body, headers={"Authorization": f"Bearer {token}"}
        )


def _create_python_fixed_run(root: Path, run_id: str = "aa11bb22cc33") -> Path:
    run_dir = root / run_id
    repo_dir = run_dir / "repo"
    repo_dir.mkdir(parents=True)
    (repo_dir / "app.py").write_text("print('hello envix')\n", encoding="utf-8")
    (repo_dir / "requirements.txt").write_text(
        "flask==3.0.0\npsycopg2-binary==2.9.9\n", encoding="utf-8"
    )
    (repo_dir / ".env").write_text("GROQ_API_KEY=gsk_ShouldNeverBeExported123\n", encoding="utf-8")

    (run_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": run_id,
            "repo_name": "octocat/python-fixed-app",
            "repo_url": "https://github.com/octocat/python-fixed-app",
            "languages": ["python"],
            "python_version": {"status": "detected", "declared": ">=3.11"},
            "detected_config_files": ["requirements.txt"],
            "dependencies": [
                {"name": "flask", "specifier": "==3.0.0", "source": "requirements.txt"},
                {"name": "psycopg2-binary", "specifier": "==2.9.9", "source": "requirements.txt"},
            ],
            "ports": [8000],
            "env_vars": [{"name": "PORT"}],
            "candidate_entry_points": [{"command": "python app.py"}],
        }),
        encoding="utf-8",
    )
    (run_dir / "prepare.json").write_text(
        json.dumps({
            "selected_image": "python:3.11-slim",
            "dependency_installation_status": "success",
            "exit_code": 0,
        }),
        encoding="utf-8",
    )
    (run_dir / "execution.json").write_text(
        json.dumps({
            "command": "python app.py",
            "execution_status": "success",
            "exit_code": 0,
            "duration_seconds": 0.35,
        }),
        encoding="utf-8",
    )
    return run_dir


def _create_node_fixed_run(root: Path, run_id: str = "dd44ee55ff66") -> Path:
    run_dir = root / run_id
    repo_dir = run_dir / "repo"
    repo_dir.mkdir(parents=True)
    (repo_dir / "server.js").write_text("console.log('node ok');\n", encoding="utf-8")
    (repo_dir / "package.json").write_text(
        json.dumps({"name": "node-api", "version": "1.0.0", "scripts": {"start": "node server.js"}}),
        encoding="utf-8",
    )
    (repo_dir / "package-lock.json").write_text('{"lockfileVersion": 3}\n', encoding="utf-8")

    (run_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": run_id,
            "repo_name": "octocat/node-api-app",
            "repo_url": "https://github.com/octocat/node-api-app",
            "languages": ["javascript"],
            "node_version": {"declared": ">=20"},
            "detected_config_files": ["package.json", "package-lock.json"],
            "ports": [3000],
            "candidate_entry_points": [{"command": "node server.js"}],
        }),
        encoding="utf-8",
    )
    (run_dir / "prepare.json").write_text(
        json.dumps({
            "selected_image": "node:20-slim",
            "dependency_installation_status": "success",
            "exit_code": 0,
        }),
        encoding="utf-8",
    )
    (run_dir / "execution.json").write_text(
        json.dumps({
            "command": "node server.js",
            "execution_status": "success",
            "exit_code": 0,
            "duration_seconds": 0.22,
        }),
        encoding="utf-8",
    )
    return run_dir


def test_export_two_repos_generates_dockerfile_lock_devcontainer_and_codespaces_links(
    tmp_path: Path,
) -> None:
    py_dir = _create_python_fixed_run(tmp_path)
    node_dir = _create_node_fixed_run(tmp_path)

    with patch.object(environment_builder, "WORKSPACE_ROOT", tmp_path):
        py_export = export_environment("aa11bb22cc33", run_dir=py_dir)
        node_export = export_environment("dd44ee55ff66", run_dir=node_dir)
        py_zip = build_reproducible_export_zip("aa11bb22cc33", run_dir=py_dir)

    # Repo 1 (Python) assertions
    assert (py_dir / "export" / "Dockerfile").is_file()
    assert (py_dir / "export" / "requirements.txt").is_file()
    assert (py_dir / "export" / "requirements.lock.txt").is_file()
    assert (py_dir / "export" / ".devcontainer" / "devcontainer.json").is_file()

    assert "FROM python:3.11-slim" in py_export["files"]["Dockerfile"]
    assert "psycopg2-binary==2.9.9" in py_export["files"]["requirements.txt"]
    assert "https://codespaces.new/octocat/python-fixed-app" in py_export["links"]["codespaces_url"]
    assert "vscode://ms-vscode-remote.remote-containers/cloneInVolume" in py_export["links"]["vscode_devcontainer_url"]
    assert "docker build -t envix-aa11bb22cc33 ." in py_export["instructions_markdown"]

    py_dev = json.loads(py_export["files"][".devcontainer/devcontainer.json"])
    assert py_dev["build"]["dockerfile"] == "../Dockerfile"
    assert py_dev["forwardPorts"] == [8000]
    assert "ms-python.python" in py_dev["customizations"]["vscode"]["extensions"]
    assert py_dev["remoteEnv"]["PORT"] == "${localEnv:PORT}"

    # Repo 2 (Node.js) assertions
    assert "FROM node:20-slim" in node_export["files"]["Dockerfile"]
    assert "npm ci" in node_export["files"]["Dockerfile"]
    assert "package-lock.json" in node_export["files"]
    assert "https://codespaces.new/octocat/node-api-app" in node_export["links"]["codespaces_url"]
    node_dev = json.loads(node_export["files"][".devcontainer/devcontainer.json"])
    assert node_dev["forwardPorts"] == [3000]
    assert "dbaeumer.vscode-eslint" in node_dev["customizations"]["vscode"]["extensions"]

    # ZIP must contain runnable repo + export files, never .env secrets
    with zipfile.ZipFile(io.BytesIO(py_zip), "r") as zf:
        names = set(zf.namelist())
        assert {
            "Dockerfile",
            "requirements.txt",
            "requirements.lock.txt",
            ".devcontainer/devcontainer.json",
            "README_REPRODUCE.md",
            "app.py",
        }.issubset(names)
        assert ".env" not in names
        assert b"gsk_ShouldNeverBeExported123" not in py_zip


def test_successful_recovery_attempt_automatically_exports_bundle(tmp_path: Path) -> None:
    run_id = "112233445566"
    run_dir = tmp_path / run_id
    repo_dir = run_dir / "repo"
    repo_dir.mkdir(parents=True)
    (repo_dir / "requirements.txt").write_text("psycopg2==2.9.9\n", encoding="utf-8")
    (run_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": run_id,
            "repo_name": "demo/auto-export",
            "detected_config_files": ["requirements.txt"],
        }),
        encoding="utf-8",
    )

    with (
        patch.object(recovery_orchestrator, "_validate_run_id", return_value=run_dir),
        patch.object(
            recovery_orchestrator,
            "prepare_and_install_environment",
            return_value={
                "selected_image": "python:3.11-slim",
                "environment_preparation_status": "success",
                "dependency_installation_status": "success",
                "exit_code": 0,
            },
        ),
        patch.object(
            recovery_orchestrator,
            "execute_in_container",
            return_value={
                "execution_status": "success",
                "exit_code": 0,
                "command": "python app.py",
            },
        ),
    ):
        result = recovery_orchestrator.run_recovery_attempt(
            run_id=run_id,
            filename="requirements.txt",
            proposed_content="psycopg2-binary==2.9.9\n",
            approved=True,
            command="python app.py",
        )

    assert result["status"] == "success"
    assert result["export"] is not None
    assert (run_dir / "export" / "Dockerfile").is_file()
    assert (run_dir / "export" / "requirements.txt").is_file()
    assert (run_dir / "export" / ".devcontainer" / "devcontainer.json").is_file()


def test_history_and_badge_endpoints_return_links_and_svg(tmp_path: Path) -> None:
    _create_python_fixed_run(tmp_path, "aa11bb22cc33")

    failed_dir = tmp_path / "ff00ff00ff00"
    (failed_dir / "repo").mkdir(parents=True)
    (failed_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": "ff00ff00ff00",
            "repo_name": "octocat/broken-app",
            "repo_url": "https://github.com/octocat/broken-app",
        }),
        encoding="utf-8",
    )
    (failed_dir / "execution.json").write_text(
        json.dumps({"execution_status": "failed", "exit_code": 1}),
        encoding="utf-8",
    )

    with (
        patch.object(env_exporter, "WORKSPACE_ROOT", tmp_path),
        patch.object(environment_builder, "WORKSPACE_ROOT", tmp_path),
    ):
        hist_resp = asyncio.run(_get("/api/history"))
        badge_ok = asyncio.run(_get("/api/badge/aa11bb22cc33.svg"))
        badge_fail = asyncio.run(_get("/api/badge/ff00ff00ff00.svg"))
        export_resp = asyncio.run(_post("/api/export/aa11bb22cc33"))
        zip_resp = asyncio.run(_get("/api/export/aa11bb22cc33/zip"))

    assert hist_resp.status_code == 200
    hist_data = hist_resp.json()
    assert hist_data["total"] == 2
    assert hist_data["verified_count"] == 1
    by_id = {item["run_id"]: item for item in hist_data["items"]}
    assert by_id["aa11bb22cc33"]["run_succeeded"] is True
    assert by_id["aa11bb22cc33"]["links"]["codespaces_url"].startswith("https://codespaces.new/")
    assert by_id["ff00ff00ff00"]["run_succeeded"] is False

    assert badge_ok.status_code == 200
    assert badge_ok.headers["content-type"].startswith("image/svg+xml")
    assert "verified &amp; running" in badge_ok.text
    assert "#2da44e" in badge_ok.text

    assert badge_fail.status_code == 200
    assert "needs fix" in badge_fail.text
    assert "#cf222e" in badge_fail.text

    assert export_resp.status_code == 200
    assert zip_resp.status_code == 200
    assert zip_resp.headers["content-type"] == "application/zip"


def test_export_and_badge_reject_path_traversal() -> None:
    with pytest.raises(WorkspaceNotFoundError):
        export_environment("../secret")
    with pytest.raises(WorkspaceNotFoundError):
        build_status_badge_svg("../secret")
