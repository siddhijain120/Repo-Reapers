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

from ai.groq_assistant import generate_pdf_narrative_with_groq, sanitize_logs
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


def _build_pdf_bytes(
    title: str,
    subtitle: str,
    summary_rows: list[tuple[str, str]],
    sections: list[tuple[str, list[str], str | None, list[list[str]] | None]],
) -> bytes:
    """Render a structured, hackathon-grade PDF using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=36,
    )
    styles = getSampleStyleSheet()

    banner_title = ParagraphStyle(
        "EnvixBannerTitle",
        parent=styles["Title"],
        fontSize=17,
        leading=21,
        textColor=colors.HexColor("#9EE838"),
        alignment=0,
        spaceAfter=2,
    )
    banner_sub = ParagraphStyle(
        "EnvixBannerSub",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#E5E7EB"),
        spaceAfter=0,
    )
    heading_style = ParagraphStyle(
        "EnvixHeading",
        parent=styles["Heading2"],
        fontSize=11.5,
        leading=15,
        textColor=colors.HexColor("#11151C"),
        spaceBefore=12,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "EnvixBody",
        parent=styles["Normal"],
        fontSize=9.3,
        leading=13.5,
        textColor=colors.HexColor("#1F2937"),
        spaceAfter=3,
    )
    code_style = ParagraphStyle(
        "EnvixCode",
        parent=styles["Code"],
        fontSize=7.8,
        leading=10.5,
        textColor=colors.HexColor("#111827"),
        backColor=colors.HexColor("#F3F4F6"),
        borderPadding=7,
    )
    cell_label_style = ParagraphStyle(
        "EnvixCellLabel",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#4B5563"),
    )
    cell_value_style = ParagraphStyle(
        "EnvixCellValue",
        parent=styles["Normal"],
        fontSize=8.8,
        leading=11.5,
        textColor=colors.HexColor("#111827"),
    )

    banner_table = Table(
        [[Paragraph(escape(title), banner_title)], [Paragraph(escape(subtitle), banner_sub)]],
        colWidths=[523],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#11151C")),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (0, 0), 12),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 12),
                ("LINEBELOW", (0, -1), (-1, -1), 3, colors.HexColor("#9EE838")),
            ]
        )
    )

    story: list[Any] = [banner_table, Spacer(1, 10)]

    if summary_rows:
        kv_data = [
            [
                Paragraph(f"<b>{escape(k)}</b>", cell_label_style),
                Paragraph(escape(v), cell_value_style),
            ]
            for k, v in summary_rows
        ]
        summary_table = Table(kv_data, colWidths=[145, 378])
        summary_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F9FAFB")),
                    ("BACKGROUND", (1, 0), (1, -1), colors.HexColor("#FFFFFF")),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        story.extend([summary_table, Spacer(1, 10)])

    for sec_title, bullets, code_block, table_rows in sections:
        story.append(Paragraph(escape(sec_title), heading_style))
        for bullet in bullets:
            story.append(Paragraph(f"&bull; {escape(bullet)}", body_style))
        if table_rows and len(table_rows) > 1:
            col_count = len(table_rows[0])
            col_w = 523 // max(col_count, 1)
            styled_rows = [
                [Paragraph(f"<b>{escape(str(c))}</b>", cell_label_style) for c in table_rows[0]]
            ] + [
                [Paragraph(escape(str(c)), cell_value_style) for c in row]
                for row in table_rows[1:]
            ]
            t = Table(styled_rows, colWidths=[col_w] * col_count)
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E5E7EB")),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ]
                )
            )
            story.extend([Spacer(1, 4), t])
        if code_block:
            story.append(Spacer(1, 4))
            story.append(Preformatted(code_block, code_style))
        story.append(Spacer(1, 8))

    doc.build(story)
    return buffer.getvalue()


def build_fix_report_pdf(run_id: str) -> bytes:
    """Generate the Fix Report PDF (plain-English story, root cause, diff, verification)."""
    run_dir = _validate_run_id(run_id)
    analysis = _load_json_optional(run_dir / "analysis.json")
    prepare = _load_json_optional(run_dir / "prepare.json")
    execution = _load_json_optional(run_dir / "execution.json")
    diagnosis = _load_json_optional(run_dir / "diagnosis.json")
    recovery = _load_json_optional(run_dir / "recovery_history.json")

    repo_name = analysis.get("repo_name") or run_id
    subtitle = f"Envix Environment Recovery Report • {repo_name} • Generated from sandboxed verification"

    # Determine status cleanly without inventing success
    install_status = prepare.get("dependency_installation_status") or "not tested"
    exec_status = execution.get("execution_status") or "not tested"
    attempts = recovery.get("attempts") or []
    latest_attempt = attempts[-1] if attempts else None

    if latest_attempt:
        overall_status = (
            "Verified Working"
            if latest_attempt.get("status") == "completed" or latest_attempt.get("exec_exit_code") == 0
            else f"Needs Review ({latest_attempt.get('status', 'failed')})"
        )
    elif exec_status == "success":
        overall_status = "Verified Working"
    elif install_status == "failed" or exec_status == "failed":
        overall_status = "Issue Detected"
    else:
        overall_status = "In Progress / Not Tested"

    py_ver = (
        (analysis.get("python_version") or {}).get("declared")
        or (analysis.get("python_version") or {}).get("inferred")
        or "3.11 (default)"
    )

    summary_rows = [
        ("Project", str(repo_name)),
        ("Runtime", f"Python {py_ver}"),
        ("Overall Outcome", overall_status),
        ("Recovery Attempts", f"{len(attempts)} / 3" if attempts else "0 / 3"),
    ]

    # 1. Plain-English Overview
    root_cause = sanitize_logs(diagnosis.get("root_cause") or "No AI diagnosis recorded yet.", 1000)
    explanation = sanitize_logs(
        diagnosis.get("explanation") or "Run AI Diagnosis in Stage 2 to generate a plain-English explanation.",
        1500,
    )
    suggested_fix = sanitize_logs(
        diagnosis.get("suggested_fix") or "Review the proposed file changes below before applying.",
        1000,
    )
    overview_bullets = [
        f"What Envix checked: Cloned {repo_name}, inspected its configuration files, and tested package installation inside an isolated sandbox.",
        f"What went wrong: {root_cause}",
        f"Recommended action: {suggested_fix}",
    ]

    # 2. Evidence from Sanitized Logs
    evidence_lines = [
        sanitize_logs(str(ev), 400) for ev in (diagnosis.get("evidence") or [])
    ] or ["No log evidence recorded."]
    sanitized_err = sanitize_logs(
        execution.get("stderr") or prepare.get("error_details") or "", 1500
    )

    # 3. AI Solution & Proposed Changes
    proposed_files = diagnosis.get("proposed_files") or []
    diff_blocks: list[str] = []
    prop_bullets: list[str] = []
    for pf in proposed_files:
        fname = pf.get("filename", "unknown")
        prop_bullets.append(
            f"{fname}: {sanitize_logs(pf.get('explanation') or 'Proposed fix', 350)}"
        )
        diff_text = pf.get("diff_lines")
        if isinstance(diff_text, list):
            diff_blocks.append(f"--- {fname} ---\n" + sanitize_logs("\n".join(diff_text), 1400))
        elif pf.get("proposed_content"):
            diff_blocks.append(f"--- {fname} (proposed) ---\n" + sanitize_logs(pf["proposed_content"], 1400))
    if not prop_bullets:
        prop_bullets = ["No proposed file changes generated."]

    # 4. Verification & Recovery Attempts Table
    attempt_table: list[list[str]] | None = None
    if attempts:
        attempt_table = [["Attempt", "File Changed", "Install Exit", "Run Exit", "Outcome"]]
        for a in attempts:
            attempt_table.append([
                f"#{a.get('attempt')}",
                str(a.get("file_changed") or "—"),
                str(a.get("install_exit_code") if a.get("install_exit_code") is not None else "—"),
                str(a.get("exec_exit_code") if a.get("exec_exit_code") is not None else "—"),
                str(a.get("status") or "—"),
            ])

    ver_bullets = [
        f"Environment Preparation: {prepare.get('environment_preparation_status') or 'not tested'}",
        f"Dependency Installation: {install_status} (exit code: {prepare.get('exit_code', 'N/A')})",
        f"Project Execution: {exec_status} (exit code: {execution.get('exit_code', 'N/A')}, duration: {execution.get('duration_seconds', 'N/A')}s)",
    ]

    # 5. Next Steps for the Developer
    entry_points = analysis.get("candidate_entry_points") or []
    run_cmd = entry_points[0].get("command") if entry_points else "python app.py"
    next_bullets = [
        "Download the Companion ZIP or apply the proposed file diff to your local project folder.",
        "Follow the Setup & Run Commands PDF to create a clean virtual environment and install dependencies.",
        f"Start your project locally using: {run_cmd}",
    ]

    sections = [
        ("1. What Happened (Plain-English Summary)", overview_bullets, None, None),
        ("2. Root Cause & Technical Explanation", [f"Root Cause: {root_cause}", f"Detailed Explanation: {explanation}"], None, None),
        ("3. Evidence from Sandbox Logs", evidence_lines, sanitized_err or None, None),
        ("4. AI Solution & Proposed File Changes", prop_bullets, "\n\n".join(diff_blocks) if diff_blocks else None, None),
        ("5. Verification & Recovery Attempts", ver_bullets, None, attempt_table),
        ("6. How to Apply & Run Next", next_bullets, None, None),
    ]
    return _build_pdf_bytes("Envix — Fix & Recovery Report", subtitle, summary_rows, sections)


def build_setup_commands_pdf(run_id: str) -> bytes:
    """Generate the Setup & Run Commands Report PDF."""
    run_dir = _validate_run_id(run_id)
    analysis = _load_json_optional(run_dir / "analysis.json")
    prepare = _load_json_optional(run_dir / "prepare.json")
    scripts = generate_local_setup_scripts(run_id)

    repo_name = analysis.get("repo_name") or run_id
    subtitle = f"Step-by-Step Local & Docker Setup Guide • {repo_name}"

    languages = analysis.get("languages") or ["python"]
    sys_deps = _extract_names(analysis.get("system_dependencies") or []) or ["None detected"]
    env_vars = _extract_names(analysis.get("env_vars") or []) or ["None detected"]
    services = _extract_names(analysis.get("external_services") or []) or ["None detected"]
    unresolved = (analysis.get("unknowns") or []) + (analysis.get("warnings") or [])
    if not unresolved:
        unresolved = ["No unresolved warnings reported."]

    selected_image = prepare.get("selected_image") or "python:3.11-slim (default if not prepared)"
    entry_points = analysis.get("candidate_entry_points") or []
    run_cmd = entry_points[0].get("command") if entry_points else "python <entry_point.py>"

    summary_rows = [
        ("Project", str(repo_name)),
        ("Languages", ", ".join(str(l) for l in languages)),
        ("Base Image", str(selected_image)),
        ("Startup Command", str(run_cmd)),
        ("OS Packages", ", ".join(sys_deps)),
        ("Env Variables", ", ".join(env_vars)),
        ("External Services", ", ".join(services)),
    ]

    docker_cmds = (
        f"# Build using Envix generated Dockerfile\n"
        f"docker build -f Dockerfile.generated -t envix-{run_id} .\n"
        f"# Run with runtime network disabled\n"
        f"docker run --rm --network=none envix-{run_id} {run_cmd}"
    )

    sections = [
        (
            "1. Before You Start",
            [
                "Make sure you have Python (or Node.js if required) and Git installed on your computer.",
                "If your project requires environment variables (listed in the table above), set them in a local .env file before starting.",
            ],
            None,
            None,
        ),
        ("2. Windows Setup Commands (PowerShell)", ["Open PowerShell inside your project folder and run:"], scripts["setup_local.ps1"], None),
        ("3. Linux / macOS Setup Commands (Bash)", ["Open Terminal inside your project folder and run:"], scripts["setup_local.sh"], None),
        ("4. Isolated Container Commands (Docker)", ["Use these commands if you prefer running the project inside Docker:"], docker_cmds, None),
        ("5. Important Notes & Warnings", [sanitize_logs(str(u), 300) for u in unresolved], None, None),
    ]
    return _build_pdf_bytes("Envix — Setup & Run Commands Guide", subtitle, summary_rows, sections)


def build_unified_report_pdf(run_id: str) -> bytes:
    """Generate one unified, AI-enriched Recovery & Setup Report PDF."""
    run_dir = _validate_run_id(run_id)
    analysis = _load_json_optional(run_dir / "analysis.json")
    prepare = _load_json_optional(run_dir / "prepare.json")
    execution = _load_json_optional(run_dir / "execution.json")
    diagnosis = _load_json_optional(run_dir / "diagnosis.json")
    recovery = _load_json_optional(run_dir / "recovery_history.json")
    scripts = generate_local_setup_scripts(run_id)

    repo_name = analysis.get("repo_name") or run_id
    subtitle = f"Complete Recovery & Setup Report • {repo_name}"

    install_status = prepare.get("dependency_installation_status") or "not tested"
    exec_status = execution.get("execution_status") or "not tested"
    attempts = recovery.get("attempts") or []
    latest_attempt = attempts[-1] if attempts else None

    if latest_attempt:
        overall_status = (
            "Verified Working"
            if latest_attempt.get("status") == "completed" or latest_attempt.get("exec_exit_code") == 0
            else f"Needs Review ({latest_attempt.get('status', 'failed')})"
        )
    elif exec_status == "success":
        overall_status = "Verified Working"
    elif install_status == "failed" or exec_status == "failed":
        overall_status = "Issue Detected"
    else:
        overall_status = "In Progress / Not Tested"

    languages = analysis.get("languages") or ["python"]
    py_ver = (
        (analysis.get("python_version") or {}).get("declared")
        or (analysis.get("python_version") or {}).get("inferred")
        or "3.11 (default)"
    )
    selected_image = prepare.get("selected_image") or "python:3.11-slim"
    entry_points = analysis.get("candidate_entry_points") or []
    run_cmd = entry_points[0].get("command") if entry_points else "python app.py"
    sys_deps = _extract_names(analysis.get("system_dependencies") or []) or ["None detected"]
    env_vars = _extract_names(analysis.get("env_vars") or []) or ["None detected"]
    services = _extract_names(analysis.get("external_services") or []) or ["None detected"]

    summary_rows = [
        ("Project", str(repo_name)),
        ("Languages & Runtime", f"{', '.join(str(l) for l in languages)} (Python {py_ver})"),
        ("Docker Base Image", str(selected_image)),
        ("Startup Command", str(run_cmd)),
        ("Overall Outcome", overall_status),
        ("Recovery Attempts", f"{len(attempts)} / 3" if attempts else "0 / 3"),
        ("Required Env Vars", ", ".join(env_vars)),
        ("OS Dependencies", ", ".join(sys_deps)),
        ("External Services", ", ".join(services)),
    ]

    # Dynamic AI-written narrative with deterministic fallback
    ai_narrative = generate_pdf_narrative_with_groq(run_id)
    root_cause = sanitize_logs(diagnosis.get("root_cause") or "No error diagnosis recorded.", 1000)
    explanation = sanitize_logs(
        diagnosis.get("explanation") or "Run AI Diagnosis in Stage 2 to generate a plain-English explanation.",
        1500,
    )

    if ai_narrative:
        story_bullets = [
            f"About This Project: {sanitize_logs(str(ai_narrative.get('project_overview', '')), 600)}",
            f"What Happened During Testing: {sanitize_logs(str(ai_narrative.get('what_happened', '')), 600)}",
            f"Fix & Verification Summary: {sanitize_logs(str(ai_narrative.get('fix_summary', '')), 600)}",
        ]
        next_steps = [
            sanitize_logs(str(step), 300)
            for step in (ai_narrative.get("next_steps") or [])
            if str(step).strip()
        ] or [
            "Apply the proposed file changes in your local project folder.",
            "Run the Windows or Linux/macOS setup commands below.",
            f"Start the project with: {run_cmd}",
        ]
    else:
        story_bullets = [
            f"About This Project: {repo_name} uses {', '.join(str(l) for l in languages)} and starts with `{run_cmd}`.",
            f"What Happened: Package installation is '{install_status}' and execution is '{exec_status}'.",
            f"Diagnosis: {root_cause}",
        ]
        next_steps = [
            "Apply any proposed file changes from Section 3 to your local project folder.",
            "Set any required environment variables (names listed above) in your local .env file.",
            f"Run the setup commands in Section 5 and start your app with `{run_cmd}`.",
        ]

    evidence_lines = [
        sanitize_logs(str(ev), 400) for ev in (diagnosis.get("evidence") or [])
    ] or ["No error evidence recorded."]
    sanitized_err = sanitize_logs(
        execution.get("stderr") or prepare.get("error_details") or "", 1500
    )

    proposed_files = diagnosis.get("proposed_files") or []
    diff_blocks: list[str] = []
    prop_bullets: list[str] = []
    for pf in proposed_files:
        fname = pf.get("filename", "unknown")
        prop_bullets.append(
            f"{fname}: {sanitize_logs(pf.get('explanation') or 'Proposed fix', 350)}"
        )
        diff_text = pf.get("diff_lines")
        if isinstance(diff_text, list):
            diff_blocks.append(f"--- {fname} ---\n" + sanitize_logs("\n".join(diff_text), 1400))
        elif pf.get("proposed_content"):
            diff_blocks.append(f"--- {fname} (proposed) ---\n" + sanitize_logs(pf["proposed_content"], 1400))
    if not prop_bullets:
        prop_bullets = ["No file modifications were required or generated."]

    attempt_table: list[list[str]] | None = None
    if attempts:
        attempt_table = [["Attempt", "File Changed", "Install Exit", "Run Exit", "Outcome"]]
        for a in attempts:
            attempt_table.append([
                f"#{a.get('attempt')}",
                str(a.get("file_changed") or "—"),
                str(a.get("install_exit_code") if a.get("install_exit_code") is not None else "—"),
                str(a.get("exec_exit_code") if a.get("exec_exit_code") is not None else "—"),
                str(a.get("status") or "—"),
            ])

    ver_bullets = [
        f"Environment Preparation: {prepare.get('environment_preparation_status') or 'not tested'}",
        f"Dependency Installation: {install_status} (exit code: {prepare.get('exit_code', 'N/A')})",
        f"Project Execution: {exec_status} (exit code: {execution.get('exit_code', 'N/A')}, duration: {execution.get('duration_seconds', 'N/A')}s)",
    ]

    docker_cmds = (
        f"# Build using Envix generated Dockerfile\n"
        f"docker build -f Dockerfile.generated -t envix-{run_id} .\n"
        f"# Run with runtime network disabled\n"
        f"docker run --rm --network=none envix-{run_id} {run_cmd}"
    )

    unresolved = (analysis.get("unknowns") or []) + (analysis.get("warnings") or [])
    if not unresolved:
        unresolved = ["No unresolved warnings reported."]

    sections = [
        ("1. Plain-English Overview (What This Repo Does & What Happened)", story_bullets, None, None),
        ("2. Root Cause & Log Evidence", [f"Root Cause: {root_cause}", f"Explanation: {explanation}", *evidence_lines], sanitized_err or None, None),
        ("3. Proposed / Applied Code Changes", prop_bullets, "\n\n".join(diff_blocks) if diff_blocks else None, None),
        ("4. Verification & Recovery Attempts", ver_bullets, None, attempt_table),
        ("5. Local Setup Commands (Windows PowerShell)", ["Run these commands inside your project folder:"], scripts["setup_local.ps1"], None),
        ("6. Local Setup Commands (Linux / macOS Bash)", ["Run these commands inside your project folder:"], scripts["setup_local.sh"], None),
        ("7. Isolated Container Commands (Docker)", ["Use these commands to run safely inside Docker:"], docker_cmds, None),
        ("8. Your Next Steps & Warnings", [*next_steps, *(sanitize_logs(str(u), 300) for u in unresolved)], None, None),
    ]
    return _build_pdf_bytes("Envix — Complete Recovery & Setup Report", subtitle, summary_rows, sections)


def build_companion_zip(run_id: str) -> bytes:
    """Package Dockerfile.generated, proposed fixes, local setup scripts, and PDFs."""
    run_dir = _validate_run_id(run_id)
    diagnosis = _load_json_optional(run_dir / "diagnosis.json")
    scripts = generate_local_setup_scripts(run_id)
    unified_pdf = build_unified_report_pdf(run_id)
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
        zf.writestr("envix_complete_report.pdf", unified_pdf)
        zf.writestr("fix_report.pdf", fix_pdf)
        zf.writestr("setup_commands_report.pdf", setup_pdf)

    return zip_buffer.getvalue()
