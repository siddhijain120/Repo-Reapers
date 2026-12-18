"""Unit tests for version and dependency compatibility resolver."""

from ai.version_resolver import resolve_version_compatibility


def test_detects_psycopg2_missing_libpq_and_suggests_binary() -> None:
    analysis = {
        "python_version": {"status": "detected", "declared": ">=3.11"},
        "dependencies": [
            {"name": "psycopg2", "specifier": "==2.9.9", "source": "requirements.txt"},
        ],
        "system_dependencies": [],
    }

    report = resolve_version_compatibility(analysis)

    assert report["compatible"] is False
    assert any(c["package"] == "psycopg2" for c in report["conflicts"])
    assert "libpq-dev" in report["missing_system_dependencies"]
    assert report["ranked_options"][0]["rank"] == 1
    assert "psycopg2-binary" in report["ranked_options"][0]["strategy"]
    assert report["ranked_options"][0]["evidence"]


def test_psycopg2_with_libpq_system_dep_has_no_conflict() -> None:
    analysis = {
        "python_version": {"status": "detected", "declared": "3.11"},
        "dependencies": [
            {"name": "psycopg2", "specifier": "==2.9.9", "source": "requirements.txt"},
        ],
        "system_dependencies": ["libpq-dev", "gcc"],
    }

    report = resolve_version_compatibility(analysis)

    assert report["compatible"] is True
    assert report["conflicts"] == []


def test_detects_legacy_tensorflow_on_python_311() -> None:
    analysis = {
        "python_version": {"status": "detected", "declared": "==3.11"},
        "dependencies": [
            {"name": "tensorflow", "specifier": "==1.15.0", "source": "requirements.txt"},
        ],
    }

    report = resolve_version_compatibility(analysis, target_python="3.11")

    assert report["compatible"] is False
    assert len(report["conflicts"]) == 1
    conflict = report["conflicts"][0]
    assert conflict["package"] == "tensorflow"
    assert "3.7" in conflict["issue"]
    assert any("tensorflow" in opt["strategy"].lower() for opt in report["ranked_options"])


def test_detects_numpy_and_pandas_incompatible_with_python_312() -> None:
    analysis = {
        "python_version": {"status": "detected", "declared": ">=3.12"},
        "dependencies": [
            {"name": "numpy", "specifier": "==1.24.0", "source": "requirements.txt"},
            {"name": "pandas", "specifier": "==1.5.3", "source": "requirements.txt"},
        ],
    }

    report = resolve_version_compatibility(analysis, target_python="3.12")

    assert report["compatible"] is False
    conflicted_pkgs = {c["package"] for c in report["conflicts"]}
    assert {"numpy", "pandas"}.issubset(conflicted_pkgs)
    assert any("python:3.11-slim" in opt["target_runtime"] for opt in report["ranked_options"])


def test_detects_node_conflict_and_preserves_optional_metadata() -> None:
    analysis = {
        "python_version": {"status": "unknown"},
        "node_version": {"declared": "20"},
        "languages": ["Python", "Node.js"],
        "dependencies": [
            {"name": "fastapi", "specifier": ">=0.115.0", "source": "requirements.txt"},
        ],
        "node_dependencies": [
            {"name": "node-sass", "specifier": "^7.0.1", "source": "package.json"},
        ],
        "env_vars": ["DATABASE_URL", "SESSION_SECRET"],
    }

    report = resolve_version_compatibility(analysis)

    assert report["compatible"] is False
    assert report["detected_node"] == "20"
    assert "Node.js" in report["languages"]
    assert report["required_env_vars"] == ["DATABASE_URL", "SESSION_SECRET"]
    assert any(c["package"] == "node-sass" for c in report["conflicts"])
    assert any("sass" in opt["strategy"].lower() for opt in report["ranked_options"])


def test_compatible_dependencies_return_clean_report() -> None:
    analysis = {
        "python_version": {"status": "detected", "declared": ">=3.11"},
        "dependencies": [
            {"name": "fastapi", "specifier": ">=0.115.0", "source": "requirements.txt"},
            {"name": "pytest", "specifier": ">=8.3.0", "source": "requirements.txt"},
        ],
    }

    report = resolve_version_compatibility(analysis, target_python="3.11")

    assert report["compatible"] is True
    assert report["conflicts"] == []
    assert report["ranked_options"][0]["rank"] == 1
