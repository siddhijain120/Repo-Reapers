"""Reproducible environment exporter, Codespaces/DevContainer generator, history, and SVG badge.

Produces self-contained, Dev Containers spec-compliant environment bundles for
analyzed and fixed repositories without ever exposing host paths or secrets.
"""

from datetime import datetime, timezone
from html import escape
import io
import json
from pathlib import Path
import re
import shlex
from typing import Any
import zipfile

import docker
from docker.errors import DockerException

from ai.groq_assistant import sanitize_logs
from analyzer.repository_analyzer import WORKSPACE_ROOT
from docker_manager.compatibility import (
    select_install_command,
    select_runtime_image,
)
from docker_manager.environment_builder import _RUN_ID_RE, _validate_run_id

_APT_PKG_RE = re.compile(r"^[a-z0-9][a-z0-9+.-]{0,63}$")
_SAFE_ENV_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
_SKIP_EXPORT_DIRS = {".git", "__pycache__", ".venv", "venv", "node_modules", ".pytest_cache"}


def _load_json_safe(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _extract_named_items(items: Any) -> list[str]:
    names: list[str] = []
    for item in items or []:
        if isinstance(item, dict) and item.get("name"):
            names.append(str(item["name"]).strip())
        elif isinstance(item, str) and item.strip():
            names.append(item.strip())
    return [n for n in names if n]


def _extract_ports(analysis: dict[str, Any]) -> list[int]:
    ports: list[int] = []
    for raw in analysis.get("ports") or []:
        candidate = raw.get("port") if isinstance(raw, dict) else raw
        try:
            port_num = int(candidate)
        except (TypeError, ValueError):
            continue
        if 1 <= port_num <= 65535 and port_num not in ports:
            ports.append(port_num)
    return ports[:10]


def _detect_repo_slug(analysis: dict[str, Any], run_id: str) -> tuple[str, str]:
    repo_name = str(analysis.get("repo_name") or run_id).strip()
    repo_url = str(analysis.get("repo_url") or "").strip()
    if not repo_url and "/" in repo_name:
        repo_url = f"https://github.com/{repo_name}"
    return repo_name, repo_url


def _build_one_click_links(
    run_id: str,
    repo_name: str,
    repo_url: str,
) -> dict[str, str]:
    github_url = repo_url or (f"https://github.com/{repo_name}" if "/" in repo_name else "")
    codespaces_url = (
        f"https://codespaces.new/{repo_name}?quickstart=1"
        if "/" in repo_name
        else "https://github.com/codespaces/new"
    )
    vscode_devcontainer_url = (
        f"vscode://ms-vscode-remote.remote-containers/cloneInVolume?url={github_url}"
        if github_url
        else "vscode://ms-vscode-remote.remote-containers/openEmptyWindow"
    )
    return {
        "repo_url": github_url,
        "codespaces_url": codespaces_url,
        "vscode_devcontainer_url": vscode_devcontainer_url,
        "export_zip_url": f"/api/export/{run_id}/zip",
        "export_json_url": f"/api/export/{run_id}",
        "badge_svg_url": f"/api/badge/{run_id}.svg",
        "report_url": f"/api/report/{run_id}",
    }


def _select_verified_command(
    analysis: dict[str, Any],
    execution: dict[str, Any],
) -> str | None:
    cmd = execution.get("command")
    if isinstance(cmd, str) and cmd.strip():
        return cmd.strip()
    entry_points = analysis.get("candidate_entry_points") or []
    if entry_points and isinstance(entry_points[0], dict):
        ep_cmd = entry_points[0].get("command")
        if isinstance(ep_cmd, str) and ep_cmd.strip():
            return ep_cmd.strip()
    return None


def _is_python_repo(analysis: dict[str, Any]) -> bool:
    languages = [str(l).lower() for l in (analysis.get("languages") or [])]
    configs = {Path(str(f)).name.lower() for f in (analysis.get("detected_config_files") or [])}
    return (
        "python" in languages
        or any(f in configs for f in ("requirements.txt", "pyproject.toml", "setup.py", "setup.cfg"))
        or bool(analysis.get("python_files_count"))
        or not languages
    )


def _is_node_repo(analysis: dict[str, Any]) -> bool:
    languages = [str(l).lower() for l in (analysis.get("languages") or [])]
    configs = {Path(str(f)).name.lower() for f in (analysis.get("detected_config_files") or [])}
    return (
        any(l in languages for l in ("javascript", "typescript", "node", "node.js"))
        or "package.json" in configs
    )


def _read_repo_file_safe(repo_dir: Path, rel_path: str) -> str | None:
    if not repo_dir.is_dir():
        return None
    cleaned = rel_path.strip().replace("\\", "/").lstrip("/")
    if not cleaned or ".." in cleaned.split("/"):
        return None
    repo_resolved = repo_dir.resolve()
    target = (repo_resolved / cleaned).resolve()
    if not target.is_relative_to(repo_resolved) or target.is_symlink() or not target.is_file():
        return None
    try:
        return target.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None


def _try_pip_freeze_from_image(run_id: str, image_id: str | None) -> str | None:
    """Best-effort pip freeze from the committed Docker image when Docker is running."""
    target_image = image_id or f"envix-env-{run_id}:latest"
    client = None
    try:
        client = docker.from_env(timeout=10)
        client.ping()
        client.images.get(target_image)
        output = client.containers.run(
            image=target_image,
            command=["pip", "freeze"],
            remove=True,
            network_disabled=True,
            mem_limit="256m",
        )
        text = output.decode("utf-8", errors="replace").strip() if isinstance(output, (bytes, bytearray)) else str(output).strip()
        return text or None
    except (DockerException, Exception):
        return None
    finally:
        if client is not None:
            try:
                client.close()
            except Exception:
                pass


def _build_requirements_and_lock(
    run_id: str,
    run_dir: Path,
    analysis: dict[str, Any],
    prepare: dict[str, Any],
) -> dict[str, str]:
    """Produce working requirements.txt and lockfile contents from the fixed workspace repo."""
    repo_dir = run_dir / "repo"
    exported: dict[str, str] = {}
    repo_name, _ = _detect_repo_slug(analysis, run_id)

    has_python = _is_python_repo(analysis)
    has_node = _is_node_repo(analysis)

    if has_python:
        req_content = _read_repo_file_safe(repo_dir, "requirements.txt")
        if req_content is None:
            deps = analysis.get("dependencies") or []
            lines: list[str] = []
            for dep in deps:
                if isinstance(dep, dict) and dep.get("name"):
                    name = str(dep["name"]).strip()
                    spec = str(dep.get("specifier") or "").strip()
                    if spec and spec.lower() not in {"any", "configured", "*"}:
                        lines.append(f"{name}{spec}")
                    else:
                        lines.append(name)
            req_content = ("\n".join(lines) + "\n") if lines else "# No Python dependencies declared\n"
        exported["requirements.txt"] = sanitize_logs(req_content, max_chars=100_000)

        frozen = None
        if prepare.get("dependency_installation_status") == "success" and prepare.get("image_id"):
            frozen = _try_pip_freeze_from_image(run_id, prepare.get("image_id"))

        if frozen:
            lock_content = (
                f"# Envix reproducible Python lock file for {repo_name} (run {run_id})\n"
                f"# Captured via `pip freeze` from verified image {prepare.get('selected_image') or 'python'}\n"
                + sanitize_logs(frozen, max_chars=100_000)
                + "\n"
            )
        else:
            lock_content = (
                f"# Envix reproducible Python lock file for {repo_name} (run {run_id})\n"
                f"# Base image: {prepare.get('selected_image') or select_runtime_image(analysis)['image']}\n"
                + exported["requirements.txt"]
            )
        exported["requirements.lock.txt"] = lock_content

    if has_node:
        for fname in ("package.json", "package-lock.json", "yarn.lock", "pnpm-lock.yaml"):
            content = _read_repo_file_safe(repo_dir, fname)
            if content is not None:
                exported[fname] = sanitize_logs(content, max_chars=500_000)

    return exported


def _build_reproducible_dockerfile(
    analysis: dict[str, Any],
    prepare: dict[str, Any],
    execution: dict[str, Any],
    exported_files: dict[str, str],
) -> str:
    """Generate a reproducible Dockerfile for running on another laptop or in a devcontainer."""
    selected_image = prepare.get("selected_image") or select_runtime_image(analysis)["image"]
    install_plan = select_install_command(analysis)
    is_python = selected_image.startswith("python:") or _is_python_repo(analysis)
    is_node = selected_image.startswith("node:") or _is_node_repo(analysis)

    lines = [
        f"# Reproducible environment exported by Envix for {analysis.get('repo_name') or 'repository'}",
        f"FROM {selected_image}",
    ]
    if is_python:
        lines.extend([
            "ENV PYTHONDONTWRITEBYTECODE=1 \\",
            "    PYTHONUNBUFFERED=1 \\",
            "    PIP_DISABLE_PIP_VERSION_CHECK=1",
        ])

    # Only include safe allowlisted apt packages if system dependencies were detected
    # and the user didn't already replace psycopg2 with psycopg2-binary.
    req_text = exported_files.get("requirements.txt", "")
    sys_deps = [
        pkg
        for pkg in _extract_named_items(analysis.get("system_dependencies"))
        if _APT_PKG_RE.match(pkg)
        and not (pkg == "libpq-dev" and "psycopg2-binary" in req_text)
    ]
    if sys_deps:
        pkg_list = " ".join(sorted(set(sys_deps)))
        lines.extend([
            "RUN apt-get update && apt-get install -y --no-install-recommends \\",
            f"    {pkg_list} \\",
            "    && rm -rf /var/lib/apt/lists/*",
        ])

    lines.append("WORKDIR /app")

    if "requirements.txt" in exported_files and is_python:
        lines.extend([
            "COPY requirements.txt /app/requirements.txt",
            "RUN pip install --no-cache-dir -r requirements.txt",
        ])
    elif install_plan.get("has_dependencies") and install_plan.get("command_display") and is_python:
        lines.extend([
            "COPY . /app/",
            f"RUN {install_plan['command_display']}",
        ])

    if is_node and "package.json" in exported_files:
        copy_targets = "package.json package-lock.json*" if "package-lock.json" in exported_files else "package.json"
        npm_cmd = "npm ci" if "package-lock.json" in exported_files else "npm install"
        lines.extend([
            f"COPY {copy_targets} /app/",
            f"RUN {npm_cmd}",
        ])

    lines.append("COPY . /app/")

    for port in _extract_ports(analysis):
        lines.append(f"EXPOSE {port}")

    verified_cmd = _select_verified_command(analysis, execution)
    if verified_cmd:
        try:
            argv = shlex.split(verified_cmd, posix=True)
        except ValueError:
            argv = []
        if argv:
            lines.append(f"CMD {json.dumps(argv)}")

    return "\n".join(lines) + "\n"


def _build_devcontainer_json(
    analysis: dict[str, Any],
    prepare: dict[str, Any],
    exported_files: dict[str, str],
) -> str:
    """Generate a Dev Containers spec-compliant .devcontainer/devcontainer.json."""
    repo_name = str(analysis.get("repo_name") or "Envix Project").strip()
    is_python = _is_python_repo(analysis)
    is_node = _is_node_repo(analysis)

    extensions: list[str] = []
    if is_python:
        extensions.extend(["ms-python.python", "ms-python.vscode-pylance"])
    if is_node:
        extensions.append("dbaeumer.vscode-eslint")

    post_cmds: list[str] = []
    if is_python and "requirements.txt" in exported_files:
        post_cmds.append("pip install --no-cache-dir -r requirements.txt")
    if is_node and "package.json" in exported_files:
        post_cmds.append("npm ci" if "package-lock.json" in exported_files else "npm install")

    remote_env: dict[str, str] = {"ENVIX_REPRODUCED": "true"}
    for env_name in _extract_named_items(analysis.get("env_vars")):
        if _SAFE_ENV_NAME_RE.match(env_name):
            remote_env[env_name] = f"${{localEnv:{env_name}}}"

    devcontainer: dict[str, Any] = {
        "$schema": "https://raw.githubusercontent.com/devcontainers/spec/main/schemas/devContainer.base.schema.json",
        "name": f"Envix — {repo_name}",
        "build": {
            "dockerfile": "../Dockerfile",
            "context": "..",
        },
        "forwardPorts": _extract_ports(analysis),
        "customizations": {
            "vscode": {
                "extensions": extensions,
            }
        },
        "remoteEnv": remote_env,
    }
    if post_cmds:
        devcontainer["postCreateCommand"] = " && ".join(post_cmds)

    # Keep metadata comment-free valid JSON per devcontainers spec
    _ = prepare  # selected image is referenced by ../Dockerfile
    return json.dumps(devcontainer, indent=2) + "\n"


def _build_reproduce_instructions(
    run_id: str,
    repo_name: str,
    links: dict[str, str],
    verified_cmd: str | None,
) -> str:
    """Generate clear one-click Codespaces, VS Code Dev Container, and laptop Docker steps."""
    image_tag = f"envix-{run_id}"
    run_cmd = verified_cmd or "<your-start-command>"
    return (
        f"# Reproducible Environment Export — {repo_name}\n\n"
        f"Exported by **Envix (Repo Reapers)** for run `{run_id}`.\n\n"
        "## 1. One-Click Open in GitHub Codespaces\n"
        f"- Launch directly: [{links['codespaces_url']}]({links['codespaces_url']})\n"
        "- Or commit the exported `Dockerfile`, `requirements.txt` / lock file, and `.devcontainer/devcontainer.json` to your fork and click **Code -> Codespaces -> Create codespace on main**.\n\n"
        "## 2. One-Click Open in VS Code Dev Containers\n"
        f"- Clone & reopen in container: `{links['vscode_devcontainer_url']}`\n"
        "- Or unzip this export bundle locally, open the folder in VS Code, and run **Dev Containers: Reopen in Container** from the Command Palette.\n\n"
        "## 3. Run on Another Laptop (Docker)\n"
        "```bash\n"
        f"unzip {run_id}-reproducible-env.zip -d envix-{run_id}\n"
        f"cd envix-{run_id}\n"
        f"docker build -t {image_tag} .\n"
        f"docker run --rm --network=none {image_tag} {run_cmd}\n"
        "```\n"
    )


def _compute_run_status(run_dir: Path) -> dict[str, Any]:
    """Derive honest verification, fixed, and badge states from persisted run artifacts."""
    prepare = _load_json_safe(run_dir / "prepare.json")
    execution = _load_json_safe(run_dir / "execution.json")
    recovery = _load_json_safe(run_dir / "recovery_history.json")
    attempts = recovery.get("attempts") if isinstance(recovery.get("attempts"), list) else []

    exec_success = (
        execution.get("execution_status") == "success"
        and execution.get("exit_code") == 0
    )
    recovery_success = any(
        isinstance(a, dict) and a.get("status") == "success" for a in attempts
    )
    recovery_exec_success = any(
        isinstance(a, dict)
        and a.get("status") == "success"
        and a.get("exec_status") == "success"
        for a in attempts
    )
    install_success = prepare.get("dependency_installation_status") == "success"

    run_succeeded = bool(exec_success or recovery_exec_success)
    fixed = bool(recovery_success or exec_success)

    if run_succeeded:
        status = "verified"
        badge_label = "verified & running"
        badge_color = "#2da44e"
    elif recovery_success:
        status = "fixed"
        badge_label = "fixed (install ok)"
        badge_color = "#2da44e"
    elif install_success and execution.get("execution_status") not in ("failed", "timed_out"):
        status = "prepared"
        badge_label = "deps installed"
        badge_color = "#0969da"
    elif (
        prepare.get("dependency_installation_status") == "failed"
        or execution.get("execution_status") in ("failed", "timed_out")
    ):
        status = "failed"
        badge_label = "needs fix"
        badge_color = "#cf222e"
    else:
        status = "analyzed"
        badge_label = "analyzed"
        badge_color = "#6e7781"

    return {
        "fixed": fixed,
        "run_succeeded": run_succeeded,
        "status": status,
        "badge_label": badge_label,
        "badge_color": badge_color,
        "attempts_used": len(attempts),
    }


def export_environment(run_id: str, run_dir: Path | None = None) -> dict[str, Any]:
    """Generate and persist Dockerfile, requirements/lock file, devcontainer.json, and instructions."""
    resolved_dir = run_dir if run_dir is not None else _validate_run_id(run_id)
    analysis = _load_json_safe(resolved_dir / "analysis.json")
    prepare = _load_json_safe(resolved_dir / "prepare.json")
    execution = _load_json_safe(resolved_dir / "execution.json")

    repo_name, repo_url = _detect_repo_slug(analysis, run_id)
    links = _build_one_click_links(run_id, repo_name, repo_url)
    verified_cmd = _select_verified_command(analysis, execution)
    run_state = _compute_run_status(resolved_dir)

    exported_files = _build_requirements_and_lock(run_id, resolved_dir, analysis, prepare)
    dockerfile_content = _build_reproducible_dockerfile(
        analysis, prepare, execution, exported_files
    )
    devcontainer_content = _build_devcontainer_json(analysis, prepare, exported_files)
    instructions_md = _build_reproduce_instructions(run_id, repo_name, links, verified_cmd)

    export_dir = resolved_dir / "export"
    devcontainer_dir = export_dir / ".devcontainer"
    devcontainer_dir.mkdir(parents=True, exist_ok=True)

    (export_dir / "Dockerfile").write_text(dockerfile_content, encoding="utf-8")
    (devcontainer_dir / "devcontainer.json").write_text(devcontainer_content, encoding="utf-8")
    (export_dir / "README_REPRODUCE.md").write_text(instructions_md, encoding="utf-8")
    for fname, content in exported_files.items():
        (export_dir / fname).write_text(content, encoding="utf-8")

    # Keep Dockerfile.generated in sync for existing companion ZIP
    if not (resolved_dir / "Dockerfile.generated").is_file():
        (resolved_dir / "Dockerfile.generated").write_text(dockerfile_content, encoding="utf-8")

    all_files = {
        "Dockerfile": dockerfile_content,
        ".devcontainer/devcontainer.json": devcontainer_content,
        "README_REPRODUCE.md": instructions_md,
        **exported_files,
    }
    manifest = {
        "run_id": run_id,
        "repo_name": repo_name,
        "repo_url": repo_url,
        "exported_at_utc": datetime.now(timezone.utc).isoformat(),
        "selected_image": prepare.get("selected_image") or select_runtime_image(analysis)["image"],
        "verified_command": verified_cmd,
        "fixed": run_state["fixed"],
        "run_succeeded": run_state["run_succeeded"],
        "status": run_state["status"],
        "badge_label": run_state["badge_label"],
        "badge_markdown": f"[![Envix {run_state['badge_label']}](http://127.0.0.1:8000{links['badge_svg_url']})]({links['repo_url'] or '#'})",
        "links": links,
        "exported_file_names": list(all_files.keys()),
        "files": all_files,
        "instructions_markdown": instructions_md,
    }
    (export_dir / "export_manifest.json").write_text(
        json.dumps(manifest, indent=2),
        encoding="utf-8",
    )
    return manifest


def build_reproducible_export_zip(run_id: str, run_dir: Path | None = None) -> bytes:
    """Build a self-contained ZIP ready to unzip and run via Docker or Dev Containers on another laptop."""
    resolved_dir = run_dir if run_dir is not None else _validate_run_id(run_id)
    manifest = export_environment(run_id, run_dir=resolved_dir)
    repo_dir = resolved_dir / "repo"

    buf = io.BytesIO()
    written_paths: set[str] = set()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        # 1. Write generated export artifacts first (Dockerfile, lockfile, devcontainer.json, instructions)
        for rel_name, content in manifest["files"].items():
            zf.writestr(rel_name, content)
            written_paths.add(rel_name)

        # 2. Include fixed repository source files (excluding secrets/.env and heavy caches)
        if repo_dir.is_dir():
            repo_resolved = repo_dir.resolve()
            for item in repo_resolved.rglob("*"):
                if item.is_symlink() or not item.is_file():
                    continue
                rel = item.relative_to(repo_resolved)
                if any(part in _SKIP_EXPORT_DIRS for part in rel.parts):
                    continue
                if rel.name == ".env" or rel.name.startswith(".env."):
                    continue
                rel_posix = rel.as_posix()
                if rel_posix in written_paths:
                    continue
                try:
                    data = item.read_bytes()
                except OSError:
                    continue
                if len(data) > 2 * 1024 * 1024:
                    continue
                zf.writestr(rel_posix, data)
                written_paths.add(rel_posix)

    return buf.getvalue()


def build_status_badge_svg(run_id: str, run_dir: Path | None = None) -> str:
    """Render a clean shields-style SVG badge reflecting whether the repo runs successfully."""
    resolved_dir = run_dir if run_dir is not None else _validate_run_id(run_id)
    state = _compute_run_status(resolved_dir)
    left_text = "Envix"
    right_text = state["badge_label"]
    color = state["badge_color"]

    left_w = max(48, len(left_text) * 7 + 16)
    right_w = max(68, len(right_text) * 6.5 + 18)
    total_w = int(left_w + right_w)
    left_cx = left_w / 2
    right_cx = left_w + (right_w / 2)

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{total_w}" height="20" role="img" '
        f'aria-label="{escape(left_text)}: {escape(right_text)}">'
        f'<linearGradient id="s" x2="0" y2="100%">'
        f'<stop offset="0" stop-color="#bbb" stop-opacity=".1"/>'
        f'<stop offset="1" stop-opacity=".1"/>'
        f'</linearGradient>'
        f'<clipPath id="r"><rect width="{total_w}" height="20" rx="3" fill="#fff"/></clipPath>'
        f'<g clip-path="url(#r)">'
        f'<rect width="{int(left_w)}" height="20" fill="#24292f"/>'
        f'<rect x="{int(left_w)}" width="{int(right_w)}" height="20" fill="{color}"/>'
        f'<rect width="{total_w}" height="20" fill="url(#s)"/>'
        f'</g>'
        f'<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" '
        f'text-rendering="geometricPrecision" font-size="11">'
        f'<text x="{left_cx:.1f}" y="14">{escape(left_text)}</text>'
        f'<text x="{right_cx:.1f}" y="14">{escape(right_text)}</text>'
        f'</g>'
        f'</svg>'
    )


def list_repo_history(workspace_root: Path | None = None) -> dict[str, Any]:
    """List analyzed, fixed, and verified repositories stored in workspace/ with links."""
    root = (workspace_root or WORKSPACE_ROOT).resolve()
    items: list[dict[str, Any]] = []

    if root.is_dir():
        for entry in root.iterdir():
            if not entry.is_dir() or not _RUN_ID_RE.match(entry.name):
                continue
            analysis_file = entry / "analysis.json"
            if not analysis_file.is_file():
                continue
            analysis = _load_json_safe(analysis_file)
            prepare = _load_json_safe(entry / "prepare.json")
            execution = _load_json_safe(entry / "execution.json")
            export_manifest = _load_json_safe(entry / "export" / "export_manifest.json")

            run_id = entry.name
            repo_name, repo_url = _detect_repo_slug(analysis, run_id)
            links = _build_one_click_links(run_id, repo_name, repo_url)
            state = _compute_run_status(entry)

            mtimes = [
                p.stat().st_mtime
                for p in (
                    entry / "export" / "export_manifest.json",
                    entry / "recovery_history.json",
                    entry / "execution.json",
                    entry / "prepare.json",
                    analysis_file,
                )
                if p.is_file()
            ]
            latest_ts = datetime.fromtimestamp(max(mtimes), tz=timezone.utc).isoformat()
            exported = (
                (entry / "export" / "Dockerfile").is_file()
                and (entry / "export" / ".devcontainer" / "devcontainer.json").is_file()
            )

            items.append(
                {
                    "run_id": run_id,
                    "repo_name": repo_name,
                    "repo_url": repo_url,
                    "timestamp_utc": export_manifest.get("exported_at_utc") or latest_ts,
                    "selected_image": prepare.get("selected_image"),
                    "command": execution.get("command"),
                    "fixed": state["fixed"],
                    "run_succeeded": state["run_succeeded"],
                    "status": state["status"],
                    "badge_label": state["badge_label"],
                    "attempts_used": state["attempts_used"],
                    "exported": exported,
                    "links": links,
                }
            )

    items.sort(key=lambda item: item["timestamp_utc"], reverse=True)
    fixed_count = sum(1 for item in items if item["fixed"])
    verified_count = sum(1 for item in items if item["run_succeeded"])
    return {
        "total": len(items),
        "fixed_count": fixed_count,
        "verified_count": verified_count,
        "items": items,
    }
