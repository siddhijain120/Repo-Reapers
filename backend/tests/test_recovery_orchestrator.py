"""Unit tests for approval-gated recovery orchestrator and 3-attempt safety cap."""

import json
from pathlib import Path
from unittest.mock import patch

import pytest

from ai import recovery_orchestrator
from ai.recovery_orchestrator import (
    MAX_RECOVERY_ATTEMPTS,
    InvalidRecoveryPathError,
    RecoveryLimitExceededError,
    get_recovery_history,
    run_recovery_attempt,
)
from docker_manager.environment_builder import ApprovalRequiredError


def _make_run_workspace(tmp_path: Path, run_id: str = "abcdef123456") -> Path:
    run_dir = tmp_path / run_id
    repo_dir = run_dir / "repo"
    repo_dir.mkdir(parents=True)
    (repo_dir / "requirements.txt").write_text("psycopg2==2.9.9\n", encoding="utf-8")
    (run_dir / "analysis.json").write_text(
        json.dumps({"run_id": run_id, "detected_config_files": ["requirements.txt"]}),
        encoding="utf-8",
    )
    return run_dir


def test_recovery_rejects_without_explicit_approval(tmp_path: Path) -> None:
    run_dir = _make_run_workspace(tmp_path)

    with (
        patch.object(recovery_orchestrator, "_validate_run_id", return_value=run_dir),
        pytest.raises(ApprovalRequiredError),
    ):
        run_recovery_attempt(
            run_id="abcdef123456",
            filename="requirements.txt",
            proposed_content="psycopg2-binary==2.9.9\n",
            approved=False,
        )

    assert (run_dir / "repo" / "requirements.txt").read_text(encoding="utf-8") == "psycopg2==2.9.9\n"
    assert not (run_dir / "recovery_history.json").exists()


@pytest.mark.parametrize(
    "bad_path",
    [
        "../secret.txt",
        "../../outside.py",
        "subdir/../../escape.txt",
        "/etc/passwd",
        "C:\\Windows\\system32\\drivers\\etc\\hosts",
        "",
        ".",
        "..",
    ],
)
def test_recovery_blocks_path_traversal(tmp_path: Path, bad_path: str) -> None:
    run_dir = _make_run_workspace(tmp_path)

    with (
        patch.object(recovery_orchestrator, "_validate_run_id", return_value=run_dir),
        pytest.raises(InvalidRecoveryPathError),
    ):
        run_recovery_attempt(
            run_id="abcdef123456",
            filename=bad_path,
            proposed_content="malicious",
            approved=True,
        )

    assert not (run_dir / "secret.txt").exists()
    assert not (tmp_path / "secret.txt").exists()


def test_recovery_enforces_three_attempt_cap(tmp_path: Path) -> None:
    run_dir = _make_run_workspace(tmp_path)

    fake_prepare = {
        "environment_preparation_status": "success",
        "dependency_installation_status": "failed",
        "exit_code": 1,
        "error_details": "pip install failed",
    }

    with (
        patch.object(recovery_orchestrator, "_validate_run_id", return_value=run_dir),
        patch.object(
            recovery_orchestrator,
            "prepare_and_install_environment",
            return_value=fake_prepare,
        ) as mock_prepare,
        patch.object(recovery_orchestrator, "execute_in_container") as mock_exec,
    ):
        for idx in range(1, MAX_RECOVERY_ATTEMPTS + 1):
            res = run_recovery_attempt(
                run_id="abcdef123456",
                filename="requirements.txt",
                proposed_content=f"flask==2.{idx}.0\n",
                approved=True,
                command="python app.py",
            )
            assert res["attempt"] == idx
            assert res["attempts_used"] == idx
            assert res["attempts_remaining"] == MAX_RECOVERY_ATTEMPTS - idx
            assert res["install_status"] == "failed"
            assert res["exec_status"] == "skipped"
            assert res["status"] == "failed"

        # Execution must not run when dependency installation failed
        mock_exec.assert_not_called()
        assert mock_prepare.call_count == MAX_RECOVERY_ATTEMPTS

        # 4th attempt must be blocked
        with pytest.raises(RecoveryLimitExceededError):
            run_recovery_attempt(
                run_id="abcdef123456",
                filename="requirements.txt",
                proposed_content="flask==3.0.0\n",
                approved=True,
            )

        history = get_recovery_history("abcdef123456")
        assert history["attempts_used"] == 3
        assert history["attempts_remaining"] == 0
        assert len(history["attempts"]) == 3


def test_recovery_writes_working_copy_runs_container_and_persists_history(
    tmp_path: Path,
) -> None:
    run_dir = _make_run_workspace(tmp_path)

    fake_prepare = {
        "environment_preparation_status": "success",
        "dependency_installation_status": "success",
        "exit_code": 0,
        "error_details": None,
    }
    fake_exec = {
        "execution_status": "success",
        "exit_code": 0,
        "failure_details": None,
    }

    with (
        patch.object(recovery_orchestrator, "_validate_run_id", return_value=run_dir),
        patch.object(
            recovery_orchestrator,
            "prepare_and_install_environment",
            return_value=fake_prepare,
        ) as mock_prepare,
        patch.object(
            recovery_orchestrator,
            "execute_in_container",
            return_value=fake_exec,
        ) as mock_exec,
    ):
        empty_hist = get_recovery_history("abcdef123456")
        assert empty_hist["attempts_used"] == 0
        assert empty_hist["attempts_remaining"] == 3

        res = run_recovery_attempt(
            run_id="abcdef123456",
            filename="requirements.txt",
            proposed_content="psycopg2-binary==2.9.9\n",
            approved=True,
            command="python -c \"print('ok')\"",
        )

    assert (run_dir / "repo" / "requirements.txt").read_text(encoding="utf-8") == "psycopg2-binary==2.9.9\n"
    mock_prepare.assert_called_once_with("abcdef123456", approved=True)
    mock_exec.assert_called_once_with(
        run_id="abcdef123456",
        command="python -c \"print('ok')\"",
        approved=True,
    )
    assert res["status"] == "success"
    assert res["install_status"] == "success"
    assert res["install_exit_code"] == 0
    assert res["exec_status"] == "success"
    assert res["exec_exit_code"] == 0

    history_file = run_dir / "recovery_history.json"
    assert history_file.is_file()
    persisted = json.loads(history_file.read_text(encoding="utf-8"))
    assert persisted["attempts_used"] == 1
    assert persisted["attempts"][0]["file_changed"] == "requirements.txt"
    assert persisted["attempts"][0]["status"] == "success"
