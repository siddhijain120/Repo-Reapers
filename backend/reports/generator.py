"""Sanitized PDF Recovery Guide and Companion ZIP generator.

Security properties:
- Validates run_id strictly (no path traversal).
- Passes all logs, stdout, stderr, and error details through sanitize_logs().
- Never exposes secret values in PDFs or ZIPs.
- Marks skipped/unrun checks as 'not tested' or 'skipped', never 'success'.
"""

from html import escape
import io
import json
from pathlib import Path
from typing import Any
import zipfile

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, Preformatted, SimpleDocTemplate, Spacer, Table, TableStyle

from ai.groq_assistant import sanitize_logs
from docker_manager.environment_builder import _validate_run_id
from docker_manager.local_setup import generate_local_setup_scripts


def _load_json_optional(path: Path) -> dict[str, Any]:
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def _extract_names(items: list[Any]) -> list[str]:
    names: list[str] = []
    for item in items or []:
        if isinstance(item, dict) and item.get("name"):
            status = item.get("status")
            names.append(f"{item['name']} ({status})" if status else str(item["name"]))
        elif isinstance(item, str) and item.strip():
            names.append(item.strip())
    return names


def _build_pdf_bytes(title: str, subtitle: str, sections: list[tuple[str, list[str], str | None]]) -> bytes:
    """Render a clean, readable PDF using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=40,
        rightMargin=40,
        topMargin=40,
        bottomMargin=40,
    )
    styles = getSampleStyleSheet()
    heading_style = ParagraphStyle(
        "EnvixHeading",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#1f2328"),
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "EnvixBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#24292f"),
    )
    code_style = ParagraphStyle(
        "EnvixCode",
        parent=styles["Code"],
        fontSize=8,
        leading=10.5,
        backColor=colors.HexColor("#f6f8fa"),
        borderPadding=6,
    )

    story: list[Any] = [
        Paragraph(escape(title), styles["Title"]),
        Paragraph(escape(subtitle), body_style),
        Spacer(1, 10),
    ]

    for sec_title, bullets, code_block in sections:
        story.append(Paragraph(escape(sec_title), heading_style))
        for bullet in bullets:
            story.append(Paragraph(f"&bull; {escape(bullet)}", body_style))
        if code_block:
            story.append(Spacer(1, 4))
            story.append(Preformatted(code_block, code_style))
        story.append(Spacer(1, 8))

    doc.build(story)
    return buffer.getvalue()


def build_fix_report_pdf(run_id: str) -> bytes:
    """Generate the Fix Report PDF (diagnosis, diff summary, recovery history, verification)."""
    run_dir = _validate_run_id(run_id)
    analysis = _load_json_optional(run_dir / "analysis.json")
    prepare = _load_json_optional(run_dir / "prepare.json")
    execution = _load_json_optional(run_dir / "execution.json")
    diagnosis = _load_json_optional(run_dir / "diagnosis.json")
    recovery = _load_json_optional(run_dir / "recovery_history.json")

    repo_name = analysis.get("repo_name") or run_id
    subtitle = f"Repository: {repo_name} | Run ID: {run_id}"

    # 1. Diagnosis Summary
    root_cause = sanitize_logs(diagnosis.get("root_cause") or "No AI diagnosis recorded yet.", 1000)
    explanation = sanitize_logs(diagnosis.get("explanation") or "Run AI Diagnosis to generate an explanation.", 1500)
    evidence_lines = [
        sanitize_logs(str(ev), 400) for ev in (diagnosis.get("evidence") or [])
    ] or ["No log evidence recorded."]

    # 2. Proposed Changes & Diff Summary
    proposed_files = diagnosis.get("proposed_files") or []
    diff_blocks: list[str] = []
    prop_bullets: list[str] = []
    for pf in proposed_files:
        fname = pf.get("filename", "unknown")
        prop_bullets.append(f"{fname}: {sanitize_logs(pf.get('explanation') or 'Proposed change', 300)}")
        diff_text = pf.get("diff_lines")
        if isinstance(diff_text, list):
            diff_blocks.append(f"--- {fname} ---\n" + sanitize_logs("\n".join(diff_text), 1200))
        elif pf.get("proposed_content"):
            diff_blocks.append(f"--- {fname} (proposed) ---\n" + sanitize_logs(pf["proposed_content"], 1200))
    if not prop_bullets:
        prop_bullets = ["No proposed file changes generated."]

    # 3. Recovery Attempt History
    attempts = recovery.get("attempts") or []
    rec_bullets = (
        [
            f"Attempt {a.get('attempt')}: file={a.get('file_changed')} | status={a.get('status')} | install_exit={a.get('install_exit_code')} | exec_exit={a.get('exec_exit_code')}"
            for a in attempts
        ]
        if attempts
        else ["No recovery retry attempts recorded."]
    )

    # 4. Verification Result (honest status for unrun checks)
    install_status = prepare.get("dependency_installation_status") or "not tested"
    exec_status = execution.get("execution_status") or "not tested"
    ver_bullets = [
        f"Environment Preparation: {prepare.get('environment_preparation_status') or 'not tested'}",
        f"Dependency Installation: {install_status} (exit code: {prepare.get('exit_code', 'N/A')})",
        f"Project Execution: {exec_status} (exit code: {execution.get('exit_code', 'N/A')}, duration: {execution.get('duration_seconds', 'N/A')}s)",
    ]

    sanitized_err = sanitize_logs(
        execution.get("stderr") or prepare.get("error_details") or "", 1500
    )

    sections = [
        ("1. Root Cause & Explanation", [f"Root Cause: {root_cause}", f"Explanation: {explanation}"], None),
        ("2. Evidence from Sanitized Logs", evidence_lines, sanitized_err or None),
        ("3. Proposed Changes & Diff Summary", prop_bullets, "\n\n".join(diff_blocks) if diff_blocks else None),
        ("4. Recovery Attempt History", rec_bullets, None),
        ("5. Verification Result", ver_bullets, None),
    ]
    return _build_pdf_bytes("Envix — Fix Report", subtitle, sections)


def build_setup_commands_pdf(run_id: str) -> bytes:
    """Generate the Setup & Run Commands Report PDF."""
    run_dir = _validate_run_id(run_id)
    analysis = _load_json_optional(run_dir / "analysis.json")
    prepare = _load_json_optional(run_dir / "prepare.json")
    scripts = generate_local_setup_scripts(run_id)

    repo_name = analysis.get("repo_name") or run_id
    subtitle = f"Repository: {repo_name} | Run ID: {run_id}"

    languages = analysis.get("languages") or ["python (default prototype assumption)"]
    sys_deps = _extract_names(analysis.get("system_dependencies") or []) or ["None detected"]
    env_vars = _extract_names(analysis.get("env_vars") or []) or ["None detected"]
    services = _extract_names(analysis.get("external_services") or []) or ["None detected"]
    unresolved = (analysis.get("unknowns") or []) + (analysis.get("warnings") or [])
    if not unresolved:
        unresolved = ["No unresolved warnings reported."]

    selected_image = prepare.get("selected_image") or "python:3.11-slim (default if not prepared)"
    entry_points = analysis.get("candidate_entry_points") or []
    run_cmd = entry_points[0].get("command") if entry_points else "python <entry_point.py>"

    docker_cmds = (
        f"# Build using Envix generated Dockerfile\n"
        f"docker build -f Dockerfile.generated -t envix-{run_id} .\n"
        f"# Run with runtime network disabled\n"
        f"docker run --rm --network=none envix-{run_id} {run_cmd}"
    )

    sections = [
        ("1. Detected Runtime & Environment Context", [
            f"Languages: {', '.join(str(l) for l in languages)}",
            f"Docker Base Image: {selected_image}",
            f"OS / System Dependencies: {', '.join(sys_deps)}",
            f"Required Environment Variables (names only): {', '.join(env_vars)}",
            f"External Services: {', '.join(services)}",
        ], None),
        ("2. Local Setup Commands (Windows PowerShell)", ["Run inside your cloned repository folder:"], scripts["setup_local.ps1"]),
        ("3. Local Setup Commands (Linux / macOS Bash)", ["Run inside your cloned repository folder:"], scripts["setup_local.sh"]),
        ("4. Docker Build & Run Commands", ["Isolated container commands:"], docker_cmds),
        ("5. Unresolved Items & Warnings", [sanitize_logs(str(u), 300) for u in unresolved], None),
    ]
    return _build_pdf_bytes("Envix — Setup & Run Commands Report", subtitle, sections)


def build_companion_zip(run_id: str) -> bytes:
    """Package Dockerfile.generated, proposed fixes, local setup scripts, and both PDFs."""
    run_dir = _validate_run_id(run_id)
    diagnosis = _load_json_optional(run_dir / "diagnosis.json")
    scripts = generate_local_setup_scripts(run_id)
    fix_pdf = build_fix_report_pdf(run_id)
    setup_pdf = build_setup_commands_pdf(run_id)

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        dockerfile_gen = run_dir / "Dockerfile.generated"
        if dockerfile_gen.is_file():
            zf.writestr("Dockerfile.generated", dockerfile_gen.read_text(encoding="utf-8"))

        for pf in diagnosis.get("proposed_files") or []:
            raw_name = str(pf.get("filename") or "proposed_fix.txt")
            safe_name = Path(raw_name).name or "proposed_fix.txt"
            content = sanitize_logs(str(pf.get("proposed_content") or ""), 50000)
            zf.writestr(f"proposed_fixes/{safe_name}", content)

        zf.writestr("setup_local.ps1", scripts["setup_local.ps1"])
        zf.writestr("setup_local.sh", scripts["setup_local.sh"])
        zf.writestr("fix_report.pdf", fix_pdf)
        zf.writestr("setup_commands_report.pdf", setup_pdf)

    return zip_buffer.getvalue()
