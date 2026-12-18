"""Local non-Docker environment setup script generator (PowerShell & Bash)."""

import json
from pathlib import Path
from typing import Any

from docker_manager.environment_builder import _validate_run_id


def _extract_names(items: list[Any]) -> list[str]:
    names: list[str] = []
    for item in items or []:
        if isinstance(item, dict) and item.get("name"):
            names.append(str(item["name"]))
        elif isinstance(item, str) and item.strip():
            names.append(item.strip())
    return names


def generate_local_setup_scripts(run_id: str) -> dict[str, str]:
    """Generate setup_local.ps1 and setup_local.sh inside workspace/<run_id>/."""
    run_dir = _validate_run_id(run_id)
    analysis_file = run_dir / "analysis.json"
    analysis: dict[str, Any] = (
        json.loads(analysis_file.read_text(encoding="utf-8"))
        if analysis_file.is_file()
        else {}
    )

    repo_name = analysis.get("repo_name") or run_id
    languages = [str(l).lower() for l in (analysis.get("languages") or [])]
    config_files = {str(f).lower() for f in (analysis.get("detected_config_files") or [])}

    has_python = "python" in languages or any(
        f in config_files for f in ("requirements.txt", "pyproject.toml", "setup.py", "setup.cfg")
    ) or not languages
    has_node = any(l in languages for l in ("javascript", "typescript", "node")) or "package.json" in config_files

    sys_deps = _extract_names(analysis.get("system_dependencies") or [])
    env_vars = _extract_names(analysis.get("env_vars") or [])
    entry_points = analysis.get("candidate_entry_points") or []
    suggested_cmd = entry_points[0].get("command") if entry_points else None

    # Build PowerShell script
    ps_lines = [
        f"# Envix Local Setup Script (Windows PowerShell) for {repo_name}",
        "# Generated for review. Run inside your cloned repository folder.",
        "",
    ]
    if sys_deps:
        ps_lines.append(f"# Detected OS/System dependencies: {', '.join(sys_deps)}")
    if env_vars:
        ps_lines.append(f"# Required environment variables (set values before running): {', '.join(env_vars)}")
    if sys_deps or env_vars:
        ps_lines.append("")

    if has_python:
        ps_lines.extend([
            "Write-Host 'Setting up Python virtual environment...'",
            "python -m venv .venv",
            ".\\.venv\\Scripts\\python.exe -m pip install --upgrade pip",
        ])
        if "requirements.txt" in config_files:
            ps_lines.append(".\\.venv\\Scripts\\pip.exe install -r requirements.txt")
        elif any(f in config_files for f in ("pyproject.toml", "setup.py", "setup.cfg")):
            ps_lines.append(".\\.venv\\Scripts\\pip.exe install .")
        ps_lines.append("")

    if has_node:
        ps_lines.extend([
            "Write-Host 'Installing Node.js dependencies...'",
            "npm.cmd ci" if "package-lock.json" in config_files else "npm.cmd install",
            "",
        ])

    if suggested_cmd:
        ps_lines.append(f"# Suggested run command: {suggested_cmd}")

    # Build Bash script
    sh_lines = [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        f"# Envix Local Setup Script (Linux/macOS) for {repo_name}",
        "",
    ]
    if sys_deps:
        sh_lines.append(f"# Detected OS/System dependencies: {', '.join(sys_deps)}")
    if env_vars:
        sh_lines.append(f"# Required environment variables (export before running): {', '.join(env_vars)}")
    if sys_deps or env_vars:
        sh_lines.append("")

    if has_python:
        sh_lines.extend([
            "echo 'Setting up Python virtual environment...'",
            "python3 -m venv .venv",
            "./.venv/bin/python -m pip install --upgrade pip",
        ])
        if "requirements.txt" in config_files:
            sh_lines.append("./.venv/bin/pip install -r requirements.txt")
        elif any(f in config_files for f in ("pyproject.toml", "setup.py", "setup.cfg")):
            sh_lines.append("./.venv/bin/pip install .")
        sh_lines.append("")

    if has_node:
        sh_lines.extend([
            "echo 'Installing Node.js dependencies...'",
            "npm ci" if "package-lock.json" in config_files else "npm install",
            "",
        ])

    if suggested_cmd:
        sh_lines.append(f"# Suggested run command: {suggested_cmd}")

    ps_content = "\n".join(ps_lines).rstrip() + "\n"
    sh_content = "\n".join(sh_lines).rstrip() + "\n"

    (run_dir / "setup_local.ps1").write_text(ps_content, encoding="utf-8")
    (run_dir / "setup_local.sh").write_text(sh_content, encoding="utf-8")

    return {
        "setup_local.ps1": ps_content,
        "setup_local.sh": sh_content,
    }
