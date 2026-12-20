"""Lightweight SQLite persistence for protected user accounts and per-user run history.

Uses Python's built-in sqlite3 (no external DB server required).
Database file lives at <WORKSPACE_ROOT>/_audit/envix.db so registered users
and run ownership survive restarts and are isolated from disposable run folders.
"""

from contextlib import contextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import sqlite3
import threading
from typing import Any, Iterator

from analyzer import repository_analyzer

_DB_LOCK = threading.Lock()


def get_db_path() -> Path:
    """Return the active SQLite database path under WORKSPACE_ROOT/_audit/envix.db."""
    override = os.environ.get("ENVIX_DB_PATH", "").strip()
    if override:
        p = Path(override)
        p.parent.mkdir(parents=True, exist_ok=True)
        return p
    db_dir = repository_analyzer.WORKSPACE_ROOT / "_audit"
    db_dir.mkdir(parents=True, exist_ok=True)
    return db_dir / "envix.db"


@contextmanager
def _connect() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        _init_schema(conn)
        yield conn
        conn.commit()
    finally:
        conn.close()


def _init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            is_protected INTEGER NOT NULL DEFAULT 1,
            created_at_utc TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS runs (
            run_id TEXT PRIMARY KEY,
            owner_username TEXT NOT NULL,
            repo_name TEXT NOT NULL,
            repo_url TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'analyzed',
            created_at_utc TEXT NOT NULL,
            updated_at_utc TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_runs_owner ON runs(owner_username);
        """
    )


def db_upsert_user(
    *,
    username: str,
    role: str,
    display_name: str,
    password_hash: str,
    is_protected: bool = True,
) -> None:
    """Insert or update a user record in SQLite (registered users are protected)."""
    now = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            """
            INSERT INTO users (username, role, display_name, password_hash, is_protected, created_at_utc)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(username) DO UPDATE SET
                role = excluded.role,
                display_name = excluded.display_name,
                password_hash = excluded.password_hash
            """,
            (username, role, display_name, password_hash, 1 if is_protected else 0, now),
        )


def db_get_user(username: str) -> dict[str, Any] | None:
    """Fetch a single user from SQLite by normalized username."""
    cleaned = (username or "").strip().lower()
    if not cleaned:
        return None
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            "SELECT username, role, display_name, password_hash, is_protected, created_at_utc FROM users WHERE username = ?",
            (cleaned,),
        ).fetchone()
    return dict(row) if row else None


def db_list_users() -> list[dict[str, Any]]:
    """List all persisted users from SQLite (without exposing hashes externally)."""
    with _DB_LOCK, _connect() as conn:
        rows = conn.execute(
            "SELECT username, role, display_name, password_hash, is_protected, created_at_utc FROM users ORDER BY created_at_utc ASC"
        ).fetchall()
    return [dict(r) for r in rows]


def db_upsert_run(
    *,
    run_id: str,
    owner_username: str,
    repo_name: str,
    repo_url: str = "",
    status: str = "analyzed",
) -> None:
    """Record or update a run's owner and latest status in SQLite."""
    now = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            """
            INSERT INTO runs (run_id, owner_username, repo_name, repo_url, status, created_at_utc, updated_at_utc)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(run_id) DO UPDATE SET
                status = excluded.status,
                updated_at_utc = excluded.updated_at_utc
            """,
            (run_id, owner_username, repo_name, repo_url, status, now, now),
        )


def db_update_run_status(run_id: str, status: str) -> None:
    """Update status for an existing run if tracked in SQLite."""
    now = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            "UPDATE runs SET status = ?, updated_at_utc = ? WHERE run_id = ?",
            (status, now, run_id),
        )


def db_get_run_owners() -> dict[str, str]:
    """Return mapping of run_id -> owner_username from SQLite."""
    with _DB_LOCK, _connect() as conn:
        rows = conn.execute("SELECT run_id, owner_username FROM runs").fetchall()
    return {str(r["run_id"]): str(r["owner_username"]) for r in rows}
