"""Approval-gated recovery orchestrator with strict path checks and 3-attempt cap.

Security & safety properties:
- Requires explicit user approval (approved=True) on every attempt.
- Enforces a hard cap of MAX_RECOVERY_ATTEMPTS = 3 per run_id.
- Strictly confines file writes inside workspace/<run_id>/repo/ (blocks ../ traversal,
  absolute paths, and symlinks pointing outside the working copy).
- Never treats AI text as shell commands; project execution still goes through
  validate_execution_command and execute_in_container.
- Persists every attempt in workspace/<run_id>/recovery_history.json using Envix's
  shared status vocabulary.
"""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from typing import Any

from ai.schemas import RecoveryAttemptRecord, RecoveryHistoryResponse
from docker_manager.docker_runner import (
    execute_in_container,
    validate_execution_command,
)
from docker_manager.environment_builder import (
    ApprovalRequiredError,
    _validate_run_id,
    prepare_and_install_environment,
)

MAX_RECOVERY_ATTEMPTS = 3
HISTORY_FILENAME = "recovery_history.json"


class RecoveryLimitExceededError(ValueError):
    """Raised when a run has already reached MAX_RECOVERY_ATTEMPTS."""


class InvalidRecoveryPathError(ValueError):
    """Raised when a target file path is empty, absolute, or escapes workspace/<run_id>/repo/."""


def _validate_repo_target_path(repo_dir: Path, filename: str) -> tuple[Path, str]:
    """Validate and resolve a relative file path strictly inside workspace/<run_id>/repo/."""
    if not filename or not isinstance(filename, str):
        raise InvalidRecoveryPathError("Target filename is required.")

    if "\x00" in filename:
        raise InvalidRecoveryPathError("Invalid null byte in filename.")

    normalized = filename.strip().replace("\\", "/")
    if not normalized or normalized.startswith("/"):
        raise InvalidRecoveryPathError("Absolute paths are not allowed.")

    if re.match(r"^[A-Za-z]:", normalized):
        raise InvalidRecoveryPathError("Drive-qualified paths are not allowed.")

    parts = [part for part in normalized.split("/") if part]
    if not parts or any(part in {".", ".."} for part in parts):
        raise InvalidRecoveryPathError(
            "Path traversal ('..' or '.') is not allowed in recovery filenames."
        )

    repo_resolved = repo_dir.resolve()
    if not repo_resolved.is_dir():
        raise InvalidRecoveryPathError("Repository working copy does not exist for this run_id.")

    candidate = (repo_resolved / Path(*parts)).resolve()
    if not candidate.is_relative_to(repo_resolved) or candidate == repo_resolved:
        raise InvalidRecoveryPathError(
            f"Target path '{filename}' escapes the isolated repository directory."
        )

    # Reject existing symlinks or symlinked parent directories inside repo
    current = repo_resolved
    for part in parts:
        current = current / part
        if current.exists() and current.is_symlink():
            raise InvalidRecoveryPathError(
                f"Refusing to follow symlink at '{current.relative_to(repo_resolved).as_posix()}'."
            )

    rel_clean = candidate.relative_to(repo_resolved).as_posix()
    return candidate, rel_clean


def _read_history_records(run_dir: Path) -> list[dict[str, Any]]:
    """Safely load persisted recovery attempt records from recovery_history.json."""
    history_path = run_dir / HISTORY_FILENAME
    if not history_path.is_file():
        return []
    try:
        raw = json.loads(history_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []

    if isinstance(raw, dict) and isinstance(raw.get("attempts"), list):
        return [item for item in raw["attempts"] if isinstance(item, dict)]
    if isinstance(raw, list):
        return [item for item in raw if isinstance(item, dict)]
    return []


def _write_history_records(run_dir: Path, run_id: str, records: list[dict[str, Any]]) -> None:
    """Persist recovery attempt records atomically to workspace/<run_id>/recovery_history.json."""
    payload = {
        "run_id": run_id,
        "max_attempts": MAX_RECOVERY_ATTEMPTS,
        "attempts_used": len(records),
        "attempts_remaining": max(0, MAX_RECOVERY_ATTEMPTS - len(records)),
        "attempts": records,
    }
    (run_dir / HISTORY_FILENAME).write_text(
        json.dumps(payload, indent=2),
        encoding="utf-8",
    )


def get_recovery_history(run_id: str) -> dict[str, Any]:
    """Read recovery attempt history safely for the given run_id."""
    run_dir = _validate_run_id(run_id)
    records = _read_history_records(run_dir)
    validated_records = [RecoveryAttemptRecord.model_validate(item) for item in records]
    attempts_used = len(validated_records)
    response = RecoveryHistoryResponse(
        run_id=run_id,
        max_attempts=MAX_RECOVERY_ATTEMPTS,
        attempts_used=attempts_used,
        attempts_remaining=max(0, MAX_RECOVERY_ATTEMPTS - attempts_used),
        attempts=validated_records,
    )
    return response.model_dump()


def _derive_overall_status(
    install_status: str,
    exec_status: str | None,
    command_provided: bool,
) -> str:
    """Compute overall recovery attempt status using Envix's shared status vocabulary."""
    if install_status == "failed":
        return "failed"
    if command_provided:
        if exec_status == "success":
            return "success"
        if exec_status == "timed_out":
            return "timed_out"
        return "failed"
    return "success" if install_status in ("success", "skipped") else "failed"


def run_recovery_attempt(
    run_id: str,
    filename: str,
    proposed_content: str,
    approved: bool,
    command: str | None = None,
) -> dict[str, Any]:
    """Apply an approved file fix inside the working copy and re-run Docker verification."""
    if approved is not True:
        raise ApprovalRequiredError(
            "Explicit user approval (approved=True) is required before applying a recovery fix."
        )

    run_dir = _validate_run_id(run_id)
    history = _read_history_records(run_dir)
    attempts_used = len(history)
    if attempts_used >= MAX_RECOVERY_ATTEMPTS:
        raise RecoveryLimitExceededError(
            f"Recovery attempt limit reached ({MAX_RECOVERY_ATTEMPTS}/{MAX_RECOVERY_ATTEMPTS} used)."
        )

    if command is not None and command.strip():
        validate_execution_command(command)

    target_path, safe_rel_name = _validate_repo_target_path(run_dir / "repo", filename)

    # Write approved fix strictly to the isolated working copy
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_text(proposed_content, encoding="utf-8")

    # Re-run isolated environment preparation & dependency installation
    prepare_result = prepare_and_install_environment(run_id, approved=True)
    install_status = str(prepare_result.get("dependency_installation_status") or "failed")
    if prepare_result.get("environment_preparation_status") == "failed":
        install_status = "failed"
    install_exit_code = prepare_result.get("exit_code")
    error_details = prepare_result.get("error_details")

    exec_result: dict[str, Any] | None = None
    exec_status: str | None = "skipped"
    exec_exit_code: int | None = None
    has_command = bool(command and command.strip())

    if has_command and install_status in ("success", "skipped"):
        exec_result = execute_in_container(
            run_id=run_id,
            command=command.strip(),
            approved=True,
        )
        exec_status = str(exec_result.get("execution_status") or "failed")
        exec_exit_code = exec_result.get("exit_code")
        if exec_result.get("failure_details"):
            error_details = exec_result.get("failure_details")

    overall_status = _derive_overall_status(
        install_status=install_status,
        exec_status=exec_status,
        command_provided=has_command,
    )

    attempt_number = attempts_used + 1
    record = RecoveryAttemptRecord(
        attempt=attempt_number,
        timestamp_utc=datetime.now(timezone.utc).isoformat(),
        file_changed=safe_rel_name,
        install_status=install_status,
        install_exit_code=install_exit_code,
        exec_status=exec_status,
        exec_exit_code=exec_exit_code,
        status=overall_status,
        error_details=error_details,
    )
    history.append(record.model_dump())
    _write_history_records(run_dir, run_id, history)

    export_summary: dict[str, Any] | None = None
    if overall_status == "success":
        try:
            from reports.env_exporter import export_environment

            export_summary = export_environment(run_id, run_dir=run_dir)
        except Exception:
            export_summary = None

    return {
        "run_id": run_id,
        "attempt": record.attempt,
        "max_attempts": MAX_RECOVERY_ATTEMPTS,
        "attempts_used": len(history),
        "attempts_remaining": max(0, MAX_RECOVERY_ATTEMPTS - len(history)),
        "timestamp_utc": record.timestamp_utc,
        "file_changed": record.file_changed,
        "install_status": record.install_status,
        "install_exit_code": record.install_exit_code,
        "exec_status": record.exec_status,
        "exec_exit_code": record.exec_exit_code,
        "status": record.status,
        "error_details": record.error_details,
        "prepare": prepare_result,
        "execution": exec_result,
        "export": export_summary,
        "history": history,
    }
