"""Tests for the Envix static GitHub repository analyzer and /api/analyze."""

import asyncio
from io import BytesIO
import json
import zipfile
from pathlib import Path
from unittest.mock import patch

import httpx
import pytest

from analyzer import repository_analyzer
from analyzer.repository_analyzer import (
    InvalidRepositoryURLError,
    _safe_resolve_within,
    analyze_repository,
    validate_github_url,
)
from app.main import app
from app.security import create_access_token


async def _post(path: str, json_body: dict) -> httpx.Response:
    token = create_access_token("developer", "developer")
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        return await client.post(
            path, json=json_body, headers={"Authorization": f"Bearer {token}"}
        )


def test_validate_github_url_accepts_public_https() -> None:
    clone_url, display, slug = validate_github_url("https://github.com/pallets/flask/")
    assert clone_url == "https://github.com/pallets/flask.git"
    assert display == "pallets/flask"
    assert slug == "flask"


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "http://github.com/pallets/flask",
        "https://gitlab.com/owner/repo",
        "git@github.com:pallets/flask.git",
        "https://user:pass@github.com/pallets/flask",
        "https://github.com/pallets/flask?tab=readme",
        "https://github.com/pallets",
        "https://github.com/pallets/flask/issues",
        "https://github.com/../etc",
    ],
)
def test_validate_github_url_rejects_invalid(bad_url: str) -> None:
    with pytest.raises(InvalidRepositoryURLError):
        validate_github_url(bad_url)


def test_safe_resolve_within_blocks_traversal(tmp_path: Path) -> None:
    root = tmp_path / "repo"
    root.mkdir()
    inside = root / "app.py"
    inside.write_text("print('hi')", encoding="utf-8")
    outside = tmp_path / "secret.txt"
    outside.write_text("secret", encoding="utf-8")

    assert _safe_resolve_within(root, inside) == inside.resolve()
    assert _safe_resolve_within(root, root / ".." / "secret.txt") is None


def test_static_analysis_does_not_execute_code(tmp_path: Path) -> None:
    marker_file = tmp_path / "executed_marker.txt"
    fake_repo = tmp_path / "run" / "repo"
    fake_repo.mkdir(parents=True)

    (fake_repo / "requirements.txt").write_text(
        "fastapi==0.115.0\nuvicorn>=0.30.0\n", encoding="utf-8"
    )
    (fake_repo / "pyproject.toml").write_text(
        '[project]\nname = "demo-app"\nversion = "0.2.0"\nrequires-python = ">=3.11"\n',
        encoding="utf-8",
    )
    (fake_repo / "setup.py").write_text(
        f'open(r"{marker_file}", "w").write("HACKED")\n', encoding="utf-8"
    )
    (fake_repo / "cli_runner.py").write_text(
        'if __name__ == "__main__":\n    print("run")\n', encoding="utf-8"
    )

    with (
        patch.object(repository_analyzer, "WORKSPACE_ROOT", tmp_path),
        patch.object(repository_analyzer, "_clone_repository", return_value=fake_repo),
    ):
        result = analyze_repository("https://github.com/example/demo-app")

    assert not marker_file.exists()
    assert result["repo_name"] == "example/demo-app"
    assert result["clone_status"] == "cloned"
    assert result["python_version"]["status"] == "detected"
    assert result["python_version"]["declared"] == ">=3.11"
    assert any(d["name"] == "fastapi" for d in result["dependencies"])
    assert "requirements.txt" in result["detected_config_files"]
    assert "pyproject.toml" in result["detected_config_files"]
    assert any(ep["path"] == "cli_runner.py" for ep in result["candidate_entry_points"])


def test_analyze_endpoint_rejects_invalid_url() -> None:
    response = asyncio.run(_post("/api/analyze", {"repo_url": "http://not-github.com/a/b"}))
    assert response.status_code == 400
    assert "detail" in response.json()


def scan_zip(tmp_path, files):
    upload = BytesIO()
    with zipfile.ZipFile(upload, "w") as archive:
        for path, content in files.items():
            archive.writestr(path, content)
    with patch.object(repository_analyzer, "WORKSPACE_ROOT", tmp_path):
        result = repository_analyzer.analyze_uploaded_zip(upload)
    saved = tmp_path / result["run_id"] / "analysis.json"
    assert json.loads(saved.read_text(encoding="utf-8")) == result
    return result


def test_python_requirements(tmp_path):
    result = scan_zip(tmp_path, {"requirements.txt": "fastapi==0.115.0", "app.py": ""})
    assert result["languages"] == ["python"]
    assert result["frameworks"] == ["fastapi"]
    assert result["dependencies"][0]["specifier"] == "==0.115.0"


def test_python_without_manifest(tmp_path):
    result = scan_zip(tmp_path, {"run.py": "if __name__ == '__main__': pass"})
    assert result["python_version"]["status"] == "unknown"
    assert result["dependencies"] == []
    assert result["candidate_entry_points"][0]["command"] == "python run.py"


@pytest.mark.parametrize("lock,manager", [
    ("package-lock.json", "npm"), ("yarn.lock", "yarn"), ("pnpm-lock.yaml", "pnpm"),
])
def test_javascript_lockfile(tmp_path, lock, manager):
    result = scan_zip(tmp_path, {
        lock: "", ".nvmrc": "20",
        "package.json": json.dumps({
            "engines": {"node": ">=18"}, "scripts": {"dev": "vite --port 5173"},
            "dependencies": {"react": "*", "express": "*", "next": "*"},
            "devDependencies": {"vite": "*"},
        }),
    })
    assert result["languages"] == ["javascript"]
    assert result["lockfiles"] == [{"source": lock, "manager": manager}]
    assert {v["declared"] for v in result["node_versions"]} == {"20", ">=18"}
    assert result["npm_scripts"][0]["name"] == "dev"
    assert result["frameworks"] == ["express", "next", "react", "vite"]
    assert result["ports"] == [5173]


def test_mixed_project(tmp_path):
    result = scan_zip(tmp_path, {
        "api/app.py": 'import fastapi\nos.getenv("REDIS_URL")\nos.environ["MYSQL_HOST"]',
        "web/app.js": "app.listen(8000); process.env.MONGO_URI",
        "web/ui.tsx": "export default 1",
        "setup.py": 'setup(install_requires=["psycopg2"])',
        "Dockerfile": "RUN apt-get install -y gcc && echo done\nEXPOSE 8080",
    })
    assert set(result["languages"]) == {"javascript", "typescript", "python"}
    assert result["system_dependencies"] == ["gcc", "libpq-dev"]
    assert result["external_services"] == ["mongodb", "mysql", "postgres", "redis"]
    assert result["ports"] == [8000, 8080]
    assert result["env_vars"] == ["MONGO_URI", "MYSQL_HOST", "REDIS_URL"]
    assert {"name": "libpq-dev", "source": "setup.py (AST)", "status": "inferred"} in (
        result["evidence"]["system_dependencies"]
    )


def test_dotenv_names_only(tmp_path):
    result = scan_zip(tmp_path, {
        ".env": "TOKEN=secret-value", ".env.example": "export API_KEY=secret-value",
    })
    assert result["env_vars"] == ["API_KEY", "TOKEN"]
    assert "secret-value" not in json.dumps(result)
    root = tmp_path / result["run_id"] / "repo"
    assert (root / ".env").read_bytes() == b"TOKEN=\n"


@pytest.mark.parametrize("path", ["../bad", "..\\bad", "/bad", "C:/bad", "a/../../bad"])
def test_zip_traversal(tmp_path, path):
    with pytest.raises(ValueError, match="Unsafe ZIP path"):
        scan_zip(tmp_path, {path: "bad"})
    assert not list(tmp_path.iterdir())


def test_zip_limits(tmp_path, monkeypatch):
    monkeypatch.setattr(repository_analyzer, "MAX_FILE_COUNT", 1)
    with pytest.raises(ValueError, match="Too many"):
        scan_zip(tmp_path, {"a": "", "b": ""})
    monkeypatch.setattr(repository_analyzer, "MAX_REPO_SIZE_BYTES", 1)
    with pytest.raises(ValueError, match="size limit"):
        scan_zip(tmp_path, {"a": "abc"})


def test_zip_skips_links_and_ignored_folders(tmp_path):
    link = zipfile.ZipInfo("link.py")
    link.external_attr = 0o120777 << 16
    files = {f"{name}/bad.py": "import flask" for name in repository_analyzer.SKIP}
    files[link] = "../outside"
    result = scan_zip(tmp_path, files)
    assert result["python_files_count"] == 0
    assert not list((tmp_path / result["run_id"] / "repo").iterdir())
