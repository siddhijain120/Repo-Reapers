"""FastAPI application entry point for Envix."""

from datetime import datetime, timezone
import platform
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from agent.system_inspector import get_system_info
from ai.groq_assistant import chat_about_run_with_groq, diagnose_run_with_groq
from analyzer.repository_analyzer import (
    InvalidRepositoryURLError,
    RepositoryCloneError,
    analyze_repository,
    analyze_uploaded_zip,
)
from app.config import settings
from docker_manager.docker_runner import (
    DEFAULT_TIMEOUT_SECONDS,
    InvalidCommandError,
    PreparedImageMissingError,
    execute_in_container,
)
from docker_manager.environment_builder import (
    ApprovalRequiredError,
    DockerUnavailableError,
    WorkspaceNotFoundError,
    prepare_and_install_environment,
)
from ai.recovery_orchestrator import (
    InvalidRecoveryPathError,
    RecoveryLimitExceededError,
    get_recovery_history,
    run_recovery_attempt,
)
from ai.schemas import AIChatRequest, RecoveryAttemptRequest
from reports.generator import (
    build_companion_zip,
    build_fix_report_pdf,
    build_setup_commands_pdf,
    build_unified_report_pdf,
)

class AnalyzeRequest(BaseModel):
    """Request payload for repository analysis."""

    repo_url: str


class PrepareRequest(BaseModel):
    """Request payload for approved Docker environment preparation and pip install."""

    run_id: str
    approved: bool = False
    python_version: str | None = None


class ExecuteRequest(BaseModel):
    """Request payload for approved project execution inside Docker."""

    run_id: str
    command: str
    approved: bool = False
    timeout_seconds: int = DEFAULT_TIMEOUT_SECONDS


class AIExplainRequest(BaseModel):
    """Request payload for Groq AI log diagnosis."""

    run_id: str

app = FastAPI(
    title=f"{settings.app_name} API",
    description=settings.subtitle,
    version=settings.version,
)

# Allow the local React (Vite) dev server to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def get_health() -> dict:
    """Return real-time backend health and active milestone capabilities."""
    return {
        "status": "healthy",
        "service": f"{settings.app_name} Backend",
        "team": settings.team_name,
        "version": settings.version,
        "environment": settings.environment,
        "python_version": platform.python_version(),
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "groq_configured": bool(settings.groq_api_key),
        "capabilities": {
            "health": True,
            "system_info": True,
            "repo_analysis": True,
            "docker_simulation": True,
            "ai_diagnosis": True,
        },
    }


@app.get("/api/system-info")
def get_system_status() -> dict:
    """Return real-time local OS, CPU, RAM, Python, Git, and Docker status."""
    return get_system_info()


@app.post("/api/analyze")
def analyze_repo_endpoint(payload: AnalyzeRequest) -> dict:
    """Clone and statically analyze a public GitHub Python repository."""
    try:
        return analyze_repository(payload.repo_url)
    except InvalidRepositoryURLError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RepositoryCloneError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/analyze/zip")
def analyze_zip_endpoint(file: UploadFile = File(...)) -> dict:
    """Extract and statically analyze an uploaded project ZIP archive."""
    try:
        return analyze_uploaded_zip(file.file, file.filename or "project.zip")
    except (InvalidRepositoryURLError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RepositoryCloneError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/prepare")
def prepare_environment_endpoint(payload: PrepareRequest) -> dict:
    """Build an isolated Docker environment and run approved dependency installation."""
    try:
        return prepare_and_install_environment(
            run_id=payload.run_id,
            approved=payload.approved,
            python_version=payload.python_version,
        )
    except ApprovalRequiredError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/execute")
def execute_project_endpoint(payload: ExecuteRequest) -> dict:
    """Run the confirmed project command inside its prepared disposable container."""
    try:
        return execute_in_container(
            run_id=payload.run_id,
            command=payload.command,
            approved=payload.approved,
            timeout_seconds=payload.timeout_seconds,
        )
    except (ApprovalRequiredError, InvalidCommandError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (WorkspaceNotFoundError, PreparedImageMissingError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/ai/explain")
def ai_explain_endpoint(payload: AIExplainRequest) -> dict:
    """Analyze sanitized installation and runtime logs using Groq AI."""
    try:
        return diagnose_run_with_groq(payload.run_id)
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/ai/chat")
def ai_chat_endpoint(payload: AIChatRequest) -> dict:
    """Answer user questions about the analyzed repository using sanitized context."""
    try:
        return chat_about_run_with_groq(
            run_id=payload.run_id,
            question=payload.question,
            history=[m.model_dump() for m in payload.history],
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}")
def get_final_report(run_id: str) -> dict:
    """Assemble the final recovery report from persisted M3-M6 artifacts."""
    import json
    from docker_manager.environment_builder import _validate_run_id

    try:
        run_dir = _validate_run_id(run_id)
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    def _load(name: str) -> dict | None:
        p = run_dir / name
        return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else None

    return {
        "run_id": run_id,
        "analysis": _load("analysis.json"),
        "prepare": _load("prepare.json"),
        "execution": _load("execution.json"),
        "diagnosis": _load("diagnosis.json"),
    }

@app.get("/api/report/{run_id}/pdf")
def download_unified_report_pdf(run_id: str) -> Response:
    """Download the unified AI-enriched Complete Recovery & Setup Report PDF."""
    try:
        pdf_bytes = build_unified_report_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-envix-report.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/pdf/fix")
def download_fix_report_pdf(run_id: str) -> Response:
    """Download the sanitized Fix Report PDF."""
    try:
        pdf_bytes = build_fix_report_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-fix-report.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/pdf/setup")
def download_setup_commands_pdf(run_id: str) -> Response:
    """Download the Setup & Run Commands Report PDF."""
    try:
        pdf_bytes = build_setup_commands_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-setup-commands.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/zip")
def download_companion_zip(run_id: str) -> Response:
    """Download the Companion ZIP (Dockerfile, proposed fixes, local scripts, and PDFs)."""
    try:
        zip_bytes = build_companion_zip(run_id)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-envix-bundle.zip"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/recover")
def recover_environment_endpoint(payload: RecoveryAttemptRequest) -> dict:
    """Apply a user-approved file fix inside the working copy and re-run Docker verification."""
    try:
        return run_recovery_attempt(
            run_id=payload.run_id,
            filename=payload.filename,
            proposed_content=payload.proposed_content,
            approved=payload.approved,
            command=payload.command,
        )
    except (ApprovalRequiredError, InvalidRecoveryPathError, InvalidCommandError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RecoveryLimitExceededError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except (WorkspaceNotFoundError, PreparedImageMissingError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/recovery/{run_id}/attempts")
def get_recovery_attempts_endpoint(run_id: str) -> dict:
    """Return persisted recovery attempts and remaining attempt budget for a run_id."""
    try:
        return get_recovery_history(run_id)
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
