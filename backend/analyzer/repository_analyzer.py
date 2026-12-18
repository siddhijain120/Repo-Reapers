"""Safe GitHub repository cloner and static project analyzer.

This module never executes repository code or installs dependencies.
"""

import stat
import zipfile
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from typing import BinaryIO
from typing import Any
from urllib.parse import urlparse
import uuid

from .adapters import Scan, SKIP, python_adapter, node_adapter

# Limits to keep cloning and static inspection fast and safe
CLONE_TIMEOUT_SECONDS = 60
MAX_FILE_COUNT = 5000
MAX_REPO_SIZE_BYTES = 100 * 1024 * 1024  # 100 MB
MAX_READ_BYTES = 512 * 1024  # 512 KB per inspected text file

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
WORKSPACE_ROOT = PROJECT_ROOT / "workspace"

_GITHUB_SEGMENT_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
class InvalidRepositoryURLError(ValueError):
    """Raised when a submitted URL is not a supported public GitHub repository."""


class RepositoryCloneError(RuntimeError):
    """Raised when git clone fails, times out, or exceeds safety limits."""


def validate_github_url(raw_url: str) -> tuple[str, str, str]:
    """Validate and normalize a public GitHub repository URL.

    Returns (normalized_clone_url, display_repo_name, repo_slug).
    """
    if not raw_url or not isinstance(raw_url, str):
        raise InvalidRepositoryURLError("Repository URL is required.")

    candidate = raw_url.strip()
    parsed = urlparse(candidate)

    if parsed.scheme != "https":
        raise InvalidRepositoryURLError(
            "Only HTTPS public GitHub repository URLs are supported."
        )
    if parsed.netloc.lower() != "github.com":
        raise InvalidRepositoryURLError(
            "Only github.com repositories are supported."
        )
    if parsed.username or parsed.password:
        raise InvalidRepositoryURLError(
            "URLs with embedded credentials are not allowed."
        )
    if parsed.query or parsed.fragment:
        raise InvalidRepositoryURLError(
            "URLs with query parameters or fragments are not supported."
        )

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) != 2:
        raise InvalidRepositoryURLError(
            "URL must point to a GitHub repository root (https://github.com/owner/repo)."
        )

    owner, repo = parts[0], parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]

    for segment in (owner, repo):
        if segment in {".", ".."} or ".." in segment or not _GITHUB_SEGMENT_RE.match(segment):
            raise InvalidRepositoryURLError("Repository owner or name contains invalid characters.")

    display_name = f"{owner}/{repo}"
    clone_url = f"https://github.com/{owner}/{repo}.git"
    return clone_url, display_name, repo


def _safe_resolve_within(root: Path, target: Path) -> Path | None:
    """Resolve target and ensure it remains strictly inside root (no traversal)."""
    try:
        resolved_root = root.resolve()
        resolved_target = target.resolve()
        if resolved_target.is_relative_to(resolved_root):
            return resolved_target
    except OSError:
        return None
    return None


def _read_text_safe(file_path: Path) -> str | None:
    """Read a UTF-8 text file up to MAX_READ_BYTES without executing anything."""
    try:
        if file_path.is_symlink():
            return None
        if file_path.stat().st_size > MAX_READ_BYTES:
            return None
        return file_path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None


def _clone_repository(clone_url: str, run_dir: Path) -> Path:
    """Shallow-clone a public GitHub repo into an isolated workspace directory."""
    git_path = shutil.which("git")
    if not git_path:
        raise RepositoryCloneError("Git CLI is not installed or not found on PATH.")

    repo_dir = run_dir / "repo"
    run_dir.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"

    try:
        result = subprocess.run(
            [
                git_path,
                "clone",
                "--depth",
                "1",
                "--single-branch",
                "--no-local",
                clone_url,
                str(repo_dir),
            ],
            capture_output=True,
            text=True,
            timeout=CLONE_TIMEOUT_SECONDS,
            env=env,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        shutil.rmtree(run_dir, ignore_errors=True)
        raise RepositoryCloneError(
            f"Git clone timed out after {CLONE_TIMEOUT_SECONDS} seconds."
        ) from exc
    except OSError as exc:
        shutil.rmtree(run_dir, ignore_errors=True)
        raise RepositoryCloneError(f"Failed to run git clone: {exc}") from exc

    if result.returncode != 0:
        shutil.rmtree(run_dir, ignore_errors=True)
        err = (result.stderr or result.stdout or "Unknown git error").strip()
        raise RepositoryCloneError(f"Git clone failed: {err}")

    return repo_dir


def _walk_repository(repo_dir: Path) -> dict[str, Any]:
    """Walk the cloned repository safely, enforcing file-count and size limits."""
    files: list[Path] = []
    total_size = 0
    truncated = False
    warnings: list[str] = []

    for current_root, dir_names, file_names in os.walk(repo_dir, followlinks=False):
        # Skip .git metadata and common virtual/cache directories
        dir_names[:] = [
            d for d in dir_names
            if d.lower() not in SKIP
            and not (Path(current_root) / d).is_symlink()
        ]
        for fname in file_names:
            candidate = Path(current_root) / fname
            if candidate.is_symlink():
                continue
            safe_path = _safe_resolve_within(repo_dir, candidate)
            if safe_path is None:
                continue
            try:
                total_size += safe_path.stat().st_size
            except OSError:
                continue

            files.append(safe_path)
            if len(files) >= MAX_FILE_COUNT:
                truncated = True
                warnings.append(
                    f"Repository exceeded {MAX_FILE_COUNT} files; inspection stopped early."
                )
                break
            if total_size > MAX_REPO_SIZE_BYTES:
                truncated = True
                warnings.append(
                    f"Repository exceeded {MAX_REPO_SIZE_BYTES // (1024 * 1024)} MB limit; inspection stopped early."
                )
                break
        if truncated:
            break

    return {
        "files": files,
        "total_size_bytes": total_size,
        "truncated": truncated,
        "warnings": warnings,
    }


def analyze_repository(repo_url: str) -> dict[str, Any]:
    """Validate, shallow-clone, and statically analyze a public GitHub repository."""
    clone_url, display_name, repo_slug = validate_github_url(repo_url)

    run_id = uuid.uuid4().hex[:12]
    run_dir = WORKSPACE_ROOT / run_id
    repo_dir = _clone_repository(clone_url, run_dir)


    return _analyze(repo_dir, run_id, display_name)


def _analyze(repo_dir: Path, run_id: str, name: str, uploaded=False) -> dict:
    walk = _walk_repository(repo_dir)
    paths = sorted(f.relative_to(repo_dir).as_posix() for f in walk["files"])
    scan = Scan(repo_dir, paths, run_id, name, walk["warnings"], _read_text_safe)
    for adapter in (python_adapter, node_adapter):
        adapter.analyze(scan)
    result = scan.result
    result.update(scan.context())
    if uploaded:
        result.update(repo_url=None, clone_status="extracted")
        result["facts"][0] = f"Extracted ZIP into isolated workspace '{run_id}'."
        if result["metadata"]["source"] == "GitHub repository URL":
            result["metadata"]["source"] = "ZIP upload"
    run_dir = WORKSPACE_ROOT / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "analysis.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result


def _extract(archive: zipfile.ZipFile, root: Path) -> None:
    entries = archive.infolist()
    if len(entries) > MAX_FILE_COUNT:
        raise ValueError("Too many ZIP entries.")
    remaining = MAX_REPO_SIZE_BYTES
    for entry in entries:
        if stat.S_ISLNK(entry.external_attr >> 16):
            continue
        name = entry.orig_filename.replace("\\", "/")
        parts = name.removesuffix("/").split("/")
        # Reject absolute paths, Windows drives, device names and ambiguous names.
        if len(parts) > 100 or any(
            part in {"", ".", ".."} or part.endswith((" ", "."))
            or ":" in part or "\x00" in part or Path(part).is_reserved()
            for part in parts
        ):
            raise ValueError("Unsafe ZIP path.")
        if entry.is_dir() or any(part.lower() in SKIP for part in parts):
            continue
        target = _safe_resolve_within(root, root.joinpath(*parts))
        if target is None:
            raise ValueError("Unsafe ZIP path.")
        if entry.file_size > remaining:
            raise ValueError("ZIP exceeds extracted size limit.")
        target.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(entry) as source, target.open("xb") as output:
            if target.name.lower() in {".env", ".env.example"}:
                # Never write uploaded dotenv values to the workspace.
                if entry.file_size > MAX_READ_BYTES:
                    continue
                data = source.read(MAX_READ_BYTES + 1)
                remaining -= len(data)
                for line in data.splitlines():
                    match = re.match(rb"\s*(?:export\s+)?([A-Za-z_]\w*)\s*=", line)
                    if match:
                        output.write(match[1] + b"=\n")
                continue
            while chunk := source.read(65536):
                remaining -= len(chunk)
                if remaining < 0:
                    raise ValueError("ZIP exceeds extracted size limit.")
                output.write(chunk)


def analyze_uploaded_zip(file: BinaryIO, filename: str = "project.zip") -> dict:
    """Analyze a seekable ZIP upload using the same pipeline as a Git clone."""
    if not filename.lower().endswith(".zip"):
        raise ValueError("Expected a .zip file.")
    if file.seek(0, os.SEEK_END) > MAX_REPO_SIZE_BYTES:
        raise ValueError("ZIP upload exceeds size limit.")
    file.seek(0)
    run_id = uuid.uuid4().hex[:12]
    run_dir = WORKSPACE_ROOT / run_id
    run_dir.mkdir(parents=True)
    root = run_dir / "repo"
    try:
        root.mkdir()
        try:
            with zipfile.ZipFile(file) as archive:
                _extract(archive, root)
        except (zipfile.BadZipFile, RuntimeError, EOFError, FileExistsError) as exc:
            raise ValueError("Invalid or unsupported ZIP archive.") from exc
        return _analyze(root, run_id, Path(filename).stem, uploaded=True)
    except Exception:
        shutil.rmtree(run_dir, ignore_errors=True)
        raise
