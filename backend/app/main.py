"""FastAPI application entry point for Envix."""

from datetime import datetime, timezone
import json
import platform
import shutil
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from agent.system_inspector import get_system_info
from ai.groq_assistant import chat_about_run_with_groq, diagnose_run_with_groq, sanitize_logs
from ai.recovery_orchestrator import (
    InvalidRecoveryPathError,
    RecoveryLimitExceededError,
    get_recovery_history,
    run_recovery_attempt,
)
from ai.schemas import AIChatRequest, RecoveryAttemptRequest
from analyzer.repository_analyzer import (
    InvalidRepositoryURLError,
    RepositoryCloneError,
    analyze_repository,
    analyze_uploaded_zip,
)
from app.config import settings
from app.database import db_get_run_owners, db_update_run_status, db_upsert_run
from app.security import (
    AuthUser,
    LoginRequest,
    RegisterRequest,
    authenticate_user,
    create_access_token,
    list_users_safe,
    rate_limit,
    read_audit_events,
    record_audit_event,
    register_user,
    require_roles,
)
from docker_manager.docker_runner import (
    DEFAULT_TIMEOUT_SECONDS,
    MAX_TIMEOUT_SECONDS,
    MIN_TIMEOUT_SECONDS,
    RUNTIME_MEM_LIMIT,
    RUNTIME_NANO_CPUS,
    RUNTIME_PIDS_LIMIT,
    InvalidCommandError,
    PreparedImageMissingError,
    execute_in_container,
)
from docker_manager.environment_builder import (
    BUILD_TIMEOUT_SECONDS,
    CONTAINER_MEM_LIMIT,
    CONTAINER_NANO_CPUS,
    CONTAINER_PIDS_LIMIT,
    INSTALL_TIMEOUT_SECONDS,
    ApprovalRequiredError,
    DockerUnavailableError,
    WorkspaceNotFoundError,
    _validate_run_id,
    prepare_and_install_environment,
)
from reports.env_exporter import (
    build_reproducible_export_zip,
    build_status_badge_svg,
    export_environment,
    list_repo_history,
)


class AnalyzeRequest(BaseModel):
    """Request payload for repository analysis."""

    repo_url: str = Field(..., min_length=1, max_length=300)


class PrepareRequest(BaseModel):
    """Request payload for approved Docker environment preparation and pip install."""

    run_id: str = Field(..., min_length=1, max_length=64)
    approved: bool = False
    python_version: str | None = Field(default=None, max_length=32)


class ExecuteRequest(BaseModel):
    """Request payload for approved project execution inside Docker."""

    run_id: str = Field(..., min_length=1, max_length=64)
    command: str = Field(..., max_length=300)
    approved: bool = False
    timeout_seconds: int = DEFAULT_TIMEOUT_SECONDS


class AIExplainRequest(BaseModel):
    """Request payload for Groq AI log diagnosis."""

    run_id: str = Field(..., min_length=1, max_length=64)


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


@app.exception_handler(Exception)
async def _unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch unexpected server errors safely without leaking internals or crashing."""
    record_audit_event(
        actor="system",
        role="system",
        action=f"{request.method} {request.url.path}",
        outcome="internal_error_500",
        status_code=500,
        detail=sanitize_logs(str(exc), max_chars=200),
    )
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal error occurred. Please check the audit log."},
    )


@app.get("/api/health", dependencies=[Depends(rate_limit("read"))])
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
            "reproducible_export": True,
            "rbac_security": True,
        },
    }


@app.post("/api/auth/login", dependencies=[Depends(rate_limit("auth"))])
def login_endpoint(payload: LoginRequest) -> dict:
    """Authenticate user credentials against hashed passwords and return a signed JWT."""
    profile = authenticate_user(payload.username, payload.password)
    if profile is None:
        record_audit_event(
            actor=payload.username,
            role="anonymous",
            action="POST /api/auth/login",
            target=payload.username,
            outcome="login_failed_401",
            status_code=401,
            detail="Invalid username or password.",
        )
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    token = create_access_token(profile["username"], profile["role"])
    record_audit_event(
        actor=profile["username"],
        role=profile["role"],
        action="POST /api/auth/login",
        target=profile["username"],
        outcome="success",
        status_code=200,
        detail="Issued JWT session token.",
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in_minutes": settings.jwt_ttl_minutes,
        "user": profile,
    }


@app.post("/api/auth/register", dependencies=[Depends(rate_limit("auth"))])
def register_endpoint(payload: RegisterRequest) -> dict:
    """Register a new developer or viewer account with salted scrypt password hashing."""
    try:
        profile = register_user(
            username=payload.username,
            password=payload.password,
            display_name=payload.display_name,
            role=payload.role,  # type: ignore[arg-type]
        )
    except PermissionError as exc:
        record_audit_event(
            actor=payload.username,
            role="anonymous",
            action="POST /api/auth/register",
            target=payload.role,
            outcome="denied_403",
            status_code=403,
            detail=str(exc),
        )
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    token = create_access_token(profile["username"], profile["role"])
    record_audit_event(
        actor=profile["username"],
        role=profile["role"],
        action="POST /api/auth/register",
        target=profile["username"],
        outcome="success",
        status_code=200,
        detail=f"Registered account with role '{profile['role']}'.",
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in_minutes": settings.jwt_ttl_minutes,
        "user": profile,
    }


@app.get("/api/auth/me", dependencies=[Depends(rate_limit("read"))])
def get_current_user_endpoint(
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Return the currently authenticated user profile and permissions."""
    return {
        "username": user.username,
        "role": user.role,
        "display_name": user.display_name,
        "permissions": list(user.permissions),
    }


@app.get("/api/system-info", dependencies=[Depends(rate_limit("read"))])
def get_system_status(
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Return real-time local OS, CPU, RAM, Python, Git, and Docker status."""
    _ = user
    return get_system_info()


@app.post("/api/analyze", dependencies=[Depends(rate_limit("heavy"))])
def analyze_repo_endpoint(
    payload: AnalyzeRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Clone and statically analyze a public GitHub Python repository."""
    try:
        result = analyze_repository(payload.repo_url)
        db_upsert_run(
            run_id=str(result.get("run_id") or ""),
            owner_username=user.username,
            repo_name=str(result.get("repo_name") or ""),
            repo_url=payload.repo_url,
            status="analyzed",
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/analyze",
            target=result.get("run_id") or payload.repo_url,
            outcome="success",
            status_code=200,
            detail=f"Analyzed {result.get('repo_name')}",
        )
        return result
    except InvalidRepositoryURLError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RepositoryCloneError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/analyze/zip", dependencies=[Depends(rate_limit("heavy"))])
def analyze_zip_endpoint(
    file: UploadFile = File(...),
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Extract and statically analyze an uploaded project ZIP archive."""
    try:
        result = analyze_uploaded_zip(file.file, file.filename or "project.zip")
        db_upsert_run(
            run_id=str(result.get("run_id") or ""),
            owner_username=user.username,
            repo_name=str(result.get("repo_name") or ""),
            repo_url="zip-upload",
            status="analyzed",
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/analyze/zip",
            target=result.get("run_id") or "zip",
            outcome="success",
            status_code=200,
            detail=f"Analyzed uploaded ZIP {result.get('repo_name')}",
        )
        return result
    except (InvalidRepositoryURLError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RepositoryCloneError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/prepare", dependencies=[Depends(rate_limit("heavy"))])
def prepare_environment_endpoint(
    payload: PrepareRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Build an isolated Docker environment and run approved dependency installation."""
    try:
        result = prepare_and_install_environment(
            run_id=payload.run_id,
            approved=payload.approved,
            python_version=payload.python_version,
        )
        db_update_run_status(
            payload.run_id,
            str(result.get("dependency_installation_status") or "prepared"),
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/prepare",
            target=payload.run_id,
            outcome=str(result.get("dependency_installation_status") or "success"),
            status_code=200,
            detail=f"Image={result.get('selected_image')}",
        )
        return result
    except ApprovalRequiredError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/execute", dependencies=[Depends(rate_limit("heavy"))])
def execute_project_endpoint(
    payload: ExecuteRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Run the confirmed project command inside its prepared disposable container."""
    try:
        result = execute_in_container(
            run_id=payload.run_id,
            command=payload.command,
            approved=payload.approved,
            timeout_seconds=payload.timeout_seconds,
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/execute",
            target=payload.run_id,
            outcome=str(result.get("execution_status") or "done"),
            status_code=200,
            detail=f"exit={result.get('exit_code')} cmd={payload.command}",
        )
        if result.get("execution_status") == "success":
            try:
                export_environment(payload.run_id)
            except Exception:
                pass
        return result
    except (ApprovalRequiredError, InvalidCommandError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (WorkspaceNotFoundError, PreparedImageMissingError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/ai/explain", dependencies=[Depends(rate_limit("heavy"))])
def ai_explain_endpoint(
    payload: AIExplainRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Analyze sanitized installation and runtime logs using Groq AI."""
    try:
        result = diagnose_run_with_groq(payload.run_id)
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/ai/explain",
            target=payload.run_id,
            outcome="success" if result.get("ai_available") else "fallback",
            status_code=200,
            detail="Sanitized AI diagnosis completed.",
        )
        return result
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/ai/chat", dependencies=[Depends(rate_limit("heavy"))])
def ai_chat_endpoint(
    payload: AIChatRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Answer user questions about the analyzed repository using sanitized context."""
    try:
        result = chat_about_run_with_groq(
            run_id=payload.run_id,
            question=payload.question,
            history=[m.model_dump() for m in payload.history],
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/ai/chat",
            target=payload.run_id,
            outcome="success" if result.get("ai_available") else "fallback",
            status_code=200,
            detail="Answered sanitized repository question.",
        )
        return result
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}", dependencies=[Depends(rate_limit("read"))])
def get_final_report(
    run_id: str,
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Assemble the final recovery report from persisted M3-M6 artifacts."""
    _ = user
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


@app.get("/api/report/{run_id}/pdf", dependencies=[Depends(rate_limit("read"))])
def download_unified_report_pdf(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> Response:
    """Download the unified AI-enriched Complete Recovery & Setup Report PDF."""
    _ = user
    from reports.generator import build_unified_report_pdf

    try:
        pdf_bytes = build_unified_report_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-envix-report.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/pdf/fix", dependencies=[Depends(rate_limit("read"))])
def download_fix_report_pdf(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> Response:
    """Download the sanitized Fix Report PDF."""
    _ = user
    from reports.generator import build_fix_report_pdf

    try:
        pdf_bytes = build_fix_report_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-fix-report.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/pdf/setup", dependencies=[Depends(rate_limit("read"))])
def download_setup_commands_pdf(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> Response:
    """Download the Setup & Run Commands Report PDF."""
    _ = user
    from reports.generator import build_setup_commands_pdf

    try:
        pdf_bytes = build_setup_commands_pdf(run_id)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-setup-commands.pdf"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/report/{run_id}/zip", dependencies=[Depends(rate_limit("read"))])
def download_companion_zip(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> Response:
    """Download the Companion ZIP (Dockerfile, proposed fixes, local scripts, and PDFs)."""
    _ = user
    from reports.generator import build_companion_zip

    try:
        zip_bytes = build_companion_zip(run_id)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{run_id}-envix-bundle.zip"'},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/recover", dependencies=[Depends(rate_limit("heavy"))])
def recover_environment_endpoint(
    payload: RecoveryAttemptRequest,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Apply a user-approved file fix inside the working copy and re-run Docker verification."""
    try:
        result = run_recovery_attempt(
            run_id=payload.run_id,
            filename=payload.filename,
            proposed_content=payload.proposed_content,
            approved=payload.approved,
            command=payload.command,
        )
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="POST /api/recover",
            target=f"{payload.run_id}:{result.get('file_changed')}",
            outcome=str(result.get("status") or "done"),
            status_code=200,
            detail=f"Attempt {result.get('attempt')}/{result.get('max_attempts')}",
        )
        return result
    except (ApprovalRequiredError, InvalidRecoveryPathError, InvalidCommandError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RecoveryLimitExceededError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except (WorkspaceNotFoundError, PreparedImageMissingError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DockerUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/recovery/{run_id}/attempts", dependencies=[Depends(rate_limit("read"))])
def get_recovery_attempts_endpoint(
    run_id: str,
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Return persisted recovery attempts and remaining attempt budget for a run_id."""
    _ = user
    try:
        return get_recovery_history(run_id)
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/export/{run_id}", dependencies=[Depends(rate_limit("heavy"))])
@app.get("/api/export/{run_id}", dependencies=[Depends(rate_limit("read"))])
def export_environment_endpoint(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> dict:
    """Export Dockerfile, requirements/lock file, devcontainer.json, and one-click instructions."""
    try:
        result = export_environment(run_id)
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="EXPORT /api/export",
            target=run_id,
            outcome="success",
            status_code=200,
            detail=f"Exported {len(result.get('exported_file_names', []))} artifacts",
        )
        return result
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/export/{run_id}/zip", dependencies=[Depends(rate_limit("read"))])
def download_reproducible_export_zip(
    run_id: str,
    user: AuthUser = Depends(require_roles("developer", "admin")),
) -> Response:
    """Download a self-contained reproducible environment ZIP for another laptop or Codespaces."""
    try:
        zip_bytes = build_reproducible_export_zip(run_id)
        record_audit_event(
            actor=user.username,
            role=user.role,
            action="GET /api/export/zip",
            target=run_id,
            outcome="success",
            status_code=200,
            detail="Downloaded reproducible environment bundle.",
        )
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{run_id}-reproducible-env.zip"'
            },
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/history", dependencies=[Depends(rate_limit("read"))])
def get_fixed_repos_history_endpoint(
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Return per-user history of analyzed, fixed, and verified repositories (admin sees all)."""
    history = list_repo_history()
    owners = db_get_run_owners()
    items = history.get("items") or []
    filtered = []
    for item in items:
        rid = str(item.get("run_id") or "")
        owner = owners.get(rid)
        enriched = {**item, "owner_username": owner or "shared"}
        if user.role == "admin" or owner is None or owner == user.username:
            filtered.append(enriched)
    return {
        **history,
        "total": len(filtered),
        "verified_count": sum(
            1 for i in filtered if i.get("status") == "verified" or i.get("verified")
        ),
        "scope": "all" if user.role == "admin" else user.username,
        "items": filtered,
    }


@app.get("/api/badge/{run_id}.svg", dependencies=[Depends(rate_limit("read"))])
def get_repo_status_badge_svg(run_id: str) -> Response:
    """Return a shields-style SVG badge indicating whether the repository runs successfully."""
    try:
        svg = build_status_badge_svg(run_id)
        return Response(
            content=svg,
            media_type="image/svg+xml",
            headers={"Cache-Control": "no-cache"},
        )
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/admin/audit", dependencies=[Depends(rate_limit("read"))])
def get_audit_trail_endpoint(
    limit: int = 100,
    user: AuthUser = Depends(require_roles("admin")),
) -> dict:
    """Admin-only: inspect sanitized security audit log entries."""
    events = read_audit_events(limit=limit)
    record_audit_event(
        actor=user.username,
        role=user.role,
        action="GET /api/admin/audit",
        target="audit_log",
        outcome="success",
        status_code=200,
        detail=f"Viewed {len(events)} audit entry/entries.",
    )
    return {"count": len(events), "events": events}


@app.get("/api/admin/users", dependencies=[Depends(rate_limit("read"))])
def get_admin_users_endpoint(
    user: AuthUser = Depends(require_roles("admin")),
) -> dict:
    """Admin-only: inspect user roles and password-hash posture without exposing secrets."""
    _ = user
    return {"users": list_users_safe()}


@app.get("/api/admin/sandbox-policy", dependencies=[Depends(rate_limit("read"))])
def get_sandbox_policy_endpoint(
    user: AuthUser = Depends(require_roles("viewer", "developer", "admin")),
) -> dict:
    """Return active sandbox container isolation and rate-limit settings."""
    _ = user
    return {
        "sandbox_isolation": {
            "host_mounts": False,
            "privileged": False,
            "cap_drop": ["ALL"],
            "security_opt": ["no-new-privileges:true"],
            "dotenv_isolated": True,
            "runtime_network_disabled": True,
            "build_limits": {
                "mem_limit": CONTAINER_MEM_LIMIT,
                "nano_cpus": CONTAINER_NANO_CPUS,
                "pids_limit": CONTAINER_PIDS_LIMIT,
                "timeout_seconds": INSTALL_TIMEOUT_SECONDS,
                "build_timeout_seconds": BUILD_TIMEOUT_SECONDS,
            },
            "runtime_limits": {
                "mem_limit": RUNTIME_MEM_LIMIT,
                "nano_cpus": RUNTIME_NANO_CPUS,
                "pids_limit": RUNTIME_PIDS_LIMIT,
                "default_timeout_seconds": DEFAULT_TIMEOUT_SECONDS,
                "min_timeout_seconds": MIN_TIMEOUT_SECONDS,
                "max_timeout_seconds": MAX_TIMEOUT_SECONDS,
            },
        },
        "rate_limits_per_minute": {
            "auth": settings.rate_limit_auth_per_min,
            "heavy": settings.rate_limit_heavy_per_min,
            "read": settings.rate_limit_read_per_min,
        },
    }


@app.delete("/api/admin/runs/{run_id}", dependencies=[Depends(rate_limit("heavy"))])
def purge_workspace_run_endpoint(
    run_id: str,
    user: AuthUser = Depends(require_roles("admin")),
) -> dict:
    """Admin-only critical action: delete an isolated workspace run directory."""
    try:
        run_dir = _validate_run_id(run_id)
    except WorkspaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    shutil.rmtree(run_dir)
    record_audit_event(
        actor=user.username,
        role=user.role,
        action="DELETE /api/admin/runs",
        target=run_id,
        outcome="success",
        status_code=200,
        detail="Purged isolated workspace run directory.",
    )
    return {"deleted": True, "run_id": run_id, "actor": user.username}
