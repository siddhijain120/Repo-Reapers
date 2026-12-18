"""Tests for Node/npm system inspection, Node Docker compatibility, and local setup scripts."""

import json
from pathlib import Path
from unittest.mock import patch

import pytest

from agent import system_inspector
from docker_manager import compatibility, environment_builder
from docker_manager.environment_builder import WorkspaceNotFoundError
from docker_manager.local_setup import generate_local_setup_scripts


def test_system_info_includes_node_and_npm_gracefully() -> None:
    with patch.object(system_inspector.shutil, "which", return_value=None):
        info = system_inspector.get_system_info()

    assert info["node"]["installed"] is False
    assert info["npm"]["installed"] is False
    assert info["node"]["version"] is None
    assert info["npm"]["version"] is None


def test_compatibility_selects_node_image_and_npm_ci() -> None:
    analysis = {
        "languages": ["javascript"],
        "detected_config_files": ["package.json", "package-lock.json"],
        "node_version": {"declared": ">=20"},
    }
    img = compatibility.select_runtime_image(analysis)
    cmd = compatibility.select_install_command(analysis)

    assert img["image"] == "node:20-slim"
    assert cmd["command_display"] == "npm ci"


def test_generate_local_setup_scripts_for_mixed_repo(tmp_path: Path) -> None:
    run_id = "abcdef123456"
    run_dir = tmp_path / run_id
    run_dir.mkdir()
    (run_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": run_id,
            "repo_name": "demo/mixed-app",
            "languages": ["python", "javascript"],
            "detected_config_files": ["requirements.txt", "package.json"],
            "system_dependencies": [{"name": "libpq-dev", "status": "detected"}],
            "env_vars": [{"name": "DATABASE_URL", "status": "detected"}],
            "candidate_entry_points": [{"command": "python app.py"}],
        }),
        encoding="utf-8",
    )

    with patch.object(environment_builder, "WORKSPACE_ROOT", tmp_path):
        scripts = generate_local_setup_scripts(run_id)

    assert "python -m venv .venv" in scripts["setup_local.ps1"]
    assert "npm.cmd install" in scripts["setup_local.ps1"]
    assert "libpq-dev" in scripts["setup_local.ps1"]
    assert "DATABASE_URL" in scripts["setup_local.ps1"]
    assert (run_dir / "setup_local.ps1").is_file()
    assert (run_dir / "setup_local.sh").is_file()


def test_local_setup_rejects_path_traversal() -> None:
    with pytest.raises(WorkspaceNotFoundError):
        generate_local_setup_scripts("../escape")
