"""Tests for Fix Report PDF, Setup Commands PDF, Companion ZIP, and secret redaction."""

import io
import json
from pathlib import Path
from unittest.mock import patch
import zipfile

import pytest

from ai.groq_assistant import chat_about_run_with_groq
from docker_manager import environment_builder
from docker_manager.environment_builder import WorkspaceNotFoundError
from reports.generator import (
    build_companion_zip,
    build_fix_report_pdf,
    build_setup_commands_pdf,
    build_unified_report_pdf,
)


def _create_sample_run(tmp_path: Path, run_id: str = "abcdef123456") -> Path:
    run_dir = tmp_path / run_id
    run_dir.mkdir(parents=True)
    (run_dir / "Dockerfile.generated").write_text("FROM python:3.11-slim\nWORKDIR /app\n", encoding="utf-8")
    (run_dir / "analysis.json").write_text(
        json.dumps({
            "run_id": run_id,
            "repo_name": "demo/broken-app",
            "languages": ["python"],
            "detected_config_files": ["requirements.txt"],
            "system_dependencies": [{"name": "libpq-dev", "status": "detected"}],
            "env_vars": [{"name": "DATABASE_URL", "status": "detected"}],
            "external_services": [{"name": "postgres", "status": "inferred"}],
            "candidate_entry_points": [{"command": "python app.py"}],
            "warnings": [],
            "unknowns": [],
        }),
        encoding="utf-8",
    )
    (run_dir / "prepare.json").write_text(
        json.dumps({
            "selected_image": "python:3.11-slim",
            "environment_preparation_status": "success",
            "dependency_installation_status": "failed",
            "exit_code": 1,
            "error_details": "GROQ_API_KEY=gsk_TopSecret1234567890 failed",
        }),
        encoding="utf-8",
    )
    (run_dir / "execution.json").write_text(
        json.dumps({
            "execution_status": "failed",
            "exit_code": 1,
            "duration_seconds": 0.42,
            "stderr": "Authorization: Bearer super_secret_token_999\nZeroDivisionError",
        }),
        encoding="utf-8",
    )
    (run_dir / "diagnosis.json").write_text(
        json.dumps({
            "root_cause": "Missing binary wheel",
            "explanation": "Use psycopg2-binary instead.",
            "evidence": ["gsk_TopSecret1234567890"],
            "proposed_files": [
                {
                    "filename": "requirements.txt",
                    "explanation": "Switch to binary wheel",
                    "proposed_content": "psycopg2-binary==2.9.9\n",
                }
            ],
        }),
        encoding="utf-8",
    )
    (run_dir / "recovery_history.json").write_text(
        json.dumps({
            "attempts": [
                {
                    "attempt": 1,
                    "file_changed": "requirements.txt",
                    "status": "completed",
                    "install_exit_code": 0,
                    "exec_exit_code": 0,
                }
            ]
        }),
        encoding="utf-8",
    )
    return run_dir


def test_pdfs_and_zip_generate_and_redact_secrets(tmp_path: Path) -> None:
    run_id = "abcdef123456"
    _create_sample_run(tmp_path, run_id)

    with patch.object(environment_builder, "WORKSPACE_ROOT", tmp_path), patch(
        "reports.generator.generate_pdf_narrative_with_groq", return_value=None
    ):
        unified_pdf = build_unified_report_pdf(run_id)
        fix_pdf = build_fix_report_pdf(run_id)
        setup_pdf = build_setup_commands_pdf(run_id)
        zip_bytes = build_companion_zip(run_id)

    assert unified_pdf.startswith(b"%PDF-")
    assert fix_pdf.startswith(b"%PDF-")
    assert setup_pdf.startswith(b"%PDF-")

    # Ensure raw secret values do NOT appear in PDFs or ZIP
    assert b"gsk_TopSecret1234567890" not in unified_pdf
    assert b"super_secret_token_999" not in unified_pdf
    assert b"gsk_TopSecret1234567890" not in fix_pdf
    assert b"super_secret_token_999" not in fix_pdf

    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        names = set(zf.namelist())
        assert {
            "Dockerfile.generated",
            "proposed_fixes/requirements.txt",
            "setup_local.ps1",
            "setup_local.sh",
            "envix_complete_report.pdf",
            "fix_report.pdf",
            "setup_commands_report.pdf",
        }.issubset(names)
        assert "psycopg2-binary==2.9.9" in zf.read("proposed_fixes/requirements.txt").decode("utf-8")


def test_report_delivery_rejects_path_traversal() -> None:
    with pytest.raises(WorkspaceNotFoundError):
        build_unified_report_pdf("../secret")
    with pytest.raises(WorkspaceNotFoundError):
        build_fix_report_pdf("../secret")
    with pytest.raises(WorkspaceNotFoundError):
        build_setup_commands_pdf("../secret")
    with pytest.raises(WorkspaceNotFoundError):
        build_companion_zip("../secret")


def test_ai_chat_handles_missing_key_gracefully(tmp_path: Path) -> None:
    from types import SimpleNamespace

    run_id = "abcdef123456"
    _create_sample_run(tmp_path, run_id)

    with patch.object(environment_builder, "WORKSPACE_ROOT", tmp_path), patch(
        "ai.groq_assistant.settings",
        SimpleNamespace(groq_api_key="", groq_model="openai/gpt-oss-120b"),
    ):
        res = chat_about_run_with_groq(run_id, "What does this repo do?")

    assert res["run_id"] == run_id
    assert res["ai_available"] is False
    assert "demo/broken-app" in res["answer"]
    assert len(res["suggested_questions"]) >= 1
