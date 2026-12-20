"""Role-based access control, JWT tokens, scrypt password hashing, rate limiting, and audit trail."""

import base64
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import threading
import time
from typing import Any, Callable, Literal

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator

from ai.groq_assistant import sanitize_logs
from analyzer.repository_analyzer import WORKSPACE_ROOT
from app.config import settings
from app.database import db_list_users, db_upsert_user

Role = Literal["viewer", "developer", "admin"]
VALID_ROLES: tuple[str, ...] = ("viewer", "developer", "admin")

_bearer_scheme = HTTPBearer(auto_error=False)
_AUDIT_LOCK = threading.Lock()


# ---------------------------------------------------------------------------
# Password hashing (salted scrypt — never stores plaintext passwords)
# ---------------------------------------------------------------------------
def hash_password(password: str, salt: bytes | None = None) -> str:
    """Hash a password using salted scrypt."""
    if not password:
        raise ValueError("Password cannot be empty.")
    used_salt = salt if salt is not None else secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=used_salt,
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${used_salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored salted scrypt hash."""
    if not password or not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    computed = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=len(expected),
    )
    return hmac.compare_digest(computed, expected)


# ---------------------------------------------------------------------------
# User store (only hashed passwords kept in memory; secrets read from .env)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class UserAccount:
    username: str
    role: Role
    display_name: str
    password_hash: str
    permissions: tuple[str, ...]


_RESERVED_USERNAMES: tuple[str, ...] = ("admin", "developer", "viewer")


def _build_user_store() -> dict[str, UserAccount]:
    """Build built-in role accounts strictly from environment variables (no fallback passwords)."""
    specs: tuple[tuple[str, Role, str, str, tuple[str, ...]], ...] = (
        (
            "admin",
            "admin",
            "Envix Admin",
            "ENVIX_ADMIN_PASSWORD",
            (
                "read:all",
                "repo:analyze",
                "sandbox:prepare",
                "sandbox:execute",
                "ai:diagnose",
                "export:bundle",
                "recovery:apply",
                "admin:audit",
                "admin:users",
                "admin:purge",
            ),
        ),
        (
            "developer",
            "developer",
            "Envix Developer",
            "ENVIX_DEV_PASSWORD",
            (
                "read:all",
                "repo:analyze",
                "sandbox:prepare",
                "sandbox:execute",
                "ai:diagnose",
                "export:bundle",
            ),
        ),
        (
            "viewer",
            "viewer",
            "Envix Viewer",
            "ENVIX_VIEWER_PASSWORD",
            ("read:all",),
        ),
    )

    store: dict[str, UserAccount] = {}
    for username, role, display_name, env_var, perms in specs:
        raw_pw = os.getenv(env_var, "").strip()
        if not raw_pw:
            continue
        store[username] = UserAccount(
            username=username,
            role=role,
            display_name=display_name,
            password_hash=hash_password(raw_pw),
            permissions=perms,
        )
    return store


def reload_user_store() -> dict[str, UserAccount]:
    """Reload built-in env-configured accounts (useful after env updates or in tests)."""
    global _USERS
    with _USER_STORE_LOCK:
        _USERS = _build_user_store()
        return _USERS


_USER_STORE_LOCK = threading.Lock()
_USERS: dict[str, UserAccount] = _build_user_store()

_ROLE_PERMISSIONS: dict[Role, tuple[str, ...]] = {
    "viewer": ("read:all",),
    "developer": (
        "read:all",
        "repo:analyze",
        "sandbox:prepare",
        "sandbox:execute",
        "ai:diagnose",
        "export:bundle",
    ),
    "admin": (
        "read:all",
        "repo:analyze",
        "sandbox:prepare",
        "sandbox:execute",
        "ai:diagnose",
        "export:bundle",
        "recovery:apply",
        "admin:audit",
        "admin:users",
        "admin:purge",
    ),
}


def _registered_users_path() -> Path:
    return WORKSPACE_ROOT / "_audit" / "users.json"


def _load_registered_users() -> dict[str, UserAccount]:
    loaded: dict[str, UserAccount] = {}

    # 1. Load persistent users from SQLite database first
    try:
        for row in db_list_users():
            role = str(row.get("role") or "").strip().lower()
            pw_hash = str(row.get("password_hash") or "")
            if role not in ("viewer", "developer") or not pw_hash.startswith("scrypt$"):
                continue
            clean_name = str(row.get("username") or "").strip().lower()
            if not clean_name:
                continue
            loaded[clean_name] = UserAccount(
                username=clean_name,
                role=role,  # type: ignore[arg-type]
                display_name=str(row.get("display_name") or clean_name),
                password_hash=pw_hash,
                permissions=_ROLE_PERMISSIONS[role],  # type: ignore[index]
            )
    except Exception:
        pass

    # 2. Also merge any legacy users.json entries
    path = _registered_users_path()
    if path.is_file():
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raw = {}
        if isinstance(raw, dict):
            for uname, info in raw.items():
                if not isinstance(info, dict):
                    continue
                role = str(info.get("role") or "").strip().lower()
                pw_hash = str(info.get("password_hash") or "")
                if role not in ("viewer", "developer") or not pw_hash.startswith("scrypt$"):
                    continue
                clean_name = str(uname).strip().lower()
                if clean_name not in loaded:
                    loaded[clean_name] = UserAccount(
                        username=clean_name,
                        role=role,  # type: ignore[arg-type]
                        display_name=str(info.get("display_name") or clean_name),
                        password_hash=pw_hash,
                        permissions=_ROLE_PERMISSIONS[role],  # type: ignore[index]
                    )
    return loaded


def _get_user_account(username: str) -> UserAccount | None:
    cleaned = (username or "").strip().lower()
    if cleaned in _USERS:
        return _USERS[cleaned]
    with _USER_STORE_LOCK:
        return _load_registered_users().get(cleaned)


def register_user(
    *,
    username: str,
    password: str,
    display_name: str | None = None,
    role: Literal["viewer", "developer"] = "developer",
) -> dict[str, Any]:
    """Create a new hashed-password account with viewer or developer role (never admin)."""
    cleaned = (username or "").strip().lower()
    if not cleaned or not cleaned.replace("_", "").replace("-", "").isalnum():
        raise ValueError("Username may only contain letters, numbers, '-' or '_'.")
    if role not in ("viewer", "developer"):
        raise PermissionError("Self-registration is limited to 'developer' or 'viewer' roles.")

    with _USER_STORE_LOCK:
        existing = _load_registered_users()
        if cleaned in _RESERVED_USERNAMES or cleaned in _USERS or cleaned in existing:
            raise FileExistsError(f"Username '{cleaned}' is reserved or already registered.")

        pw_hash = hash_password(password)
        display = (display_name or cleaned).strip()[:64] or cleaned
        path = _registered_users_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        raw: dict[str, Any] = {}
        if path.is_file():
            try:
                loaded_raw = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(loaded_raw, dict):
                    raw = loaded_raw
            except (OSError, json.JSONDecodeError):
                raw = {}
        raw[cleaned] = {
            "username": cleaned,
            "role": role,
            "display_name": display,
            "password_hash": pw_hash,
            "created_at_utc": datetime.now(timezone.utc).isoformat(),
        }
        path.write_text(json.dumps(raw, indent=2), encoding="utf-8")
        db_upsert_user(
            username=cleaned,
            role=role,
            display_name=display,
            password_hash=pw_hash,
            is_protected=True,
        )

    return {
        "username": cleaned,
        "role": role,
        "display_name": display,
        "permissions": list(_ROLE_PERMISSIONS[role]),
    }


def authenticate_user(username: str, password: str) -> dict[str, Any] | None:
    """Authenticate credentials against hashed passwords; never returns password_hash."""
    acct = _get_user_account(username)
    if acct is None or not verify_password(password, acct.password_hash):
        return None
    return {
        "username": acct.username,
        "role": acct.role,
        "display_name": acct.display_name,
        "permissions": list(acct.permissions),
    }


def list_users_safe() -> list[dict[str, Any]]:
    """Return user directory without password hashes or secrets."""
    with _USER_STORE_LOCK:
        combined = {**_USERS, **_load_registered_users()}
    return [
        {
            "username": acct.username,
            "role": acct.role,
            "display_name": acct.display_name,
            "permissions": list(acct.permissions),
            "password_hashed": acct.password_hash.startswith("scrypt$"),
        }
        for acct in combined.values()
    ]


# ---------------------------------------------------------------------------
# JWT tokens (HMAC-SHA256)
# ---------------------------------------------------------------------------
def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_access_token(
    username: str,
    role: Role,
    expires_minutes: int | None = None,
) -> str:
    """Create a signed HS256 JWT access token."""
    ttl = expires_minutes if expires_minutes is not None else settings.jwt_ttl_minutes
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": username,
        "role": role,
        "iat": now,
        "exp": now + max(1, ttl) * 60,
        "jti": secrets.token_hex(8),
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(
        settings.jwt_secret.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


@dataclass(frozen=True)
class AuthUser:
    username: str
    role: Role
    display_name: str
    permissions: tuple[str, ...]


def decode_access_token(token: str) -> AuthUser:
    """Validate HS256 JWT signature, expiry, and role."""
    parts = (token or "").strip().split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")

    h_b64, p_b64, s_b64 = parts
    try:
        header = json.loads(_b64url_decode(h_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        sig = _b64url_decode(s_b64)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Malformed authentication token.") from exc

    if header.get("alg") != "HS256":
        raise HTTPException(status_code=401, detail="Unsupported token algorithm.")

    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    expected_sig = hmac.new(
        settings.jwt_secret.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid token signature.")

    exp = payload.get("exp")
    if not isinstance(exp, int) or exp < int(time.time()):
        raise HTTPException(status_code=401, detail="Authentication token has expired.")

    username = str(payload.get("sub") or "").strip().lower()
    role = str(payload.get("role") or "").strip().lower()
    acct = _get_user_account(username)
    if acct is None or role != acct.role or role not in VALID_ROLES:
        raise HTTPException(status_code=401, detail="Token subject or role is invalid.")

    return AuthUser(
        username=acct.username,
        role=acct.role,
        display_name=acct.display_name,
        permissions=acct.permissions,
    )


# ---------------------------------------------------------------------------
# Audit Trail (append-only sanitized JSONL)
# ---------------------------------------------------------------------------
def _audit_file_path() -> Path:
    return WORKSPACE_ROOT / "_audit" / "audit_log.jsonl"


def record_audit_event(
    *,
    actor: str,
    role: str,
    action: str,
    target: str = "-",
    outcome: str = "success",
    status_code: int = 200,
    detail: str | None = None,
) -> dict[str, Any]:
    """Append a sanitized security audit event to workspace/_audit/audit_log.jsonl."""
    entry = {
        "id": secrets.token_hex(6),
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "actor": sanitize_logs(actor, max_chars=80) or "anonymous",
        "role": sanitize_logs(role, max_chars=32) or "anonymous",
        "action": sanitize_logs(action, max_chars=120),
        "target": sanitize_logs(target, max_chars=120) or "-",
        "outcome": outcome,
        "status_code": int(status_code),
        "detail": sanitize_logs(detail, max_chars=300) if detail else None,
    }
    audit_path = _audit_file_path()
    with _AUDIT_LOCK:
        audit_path.parent.mkdir(parents=True, exist_ok=True)
        with audit_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")
    return entry


def read_audit_events(limit: int = 100) -> list[dict[str, Any]]:
    """Read newest-first sanitized audit log entries."""
    audit_path = _audit_file_path()
    if not audit_path.is_file():
        return []
    bounded = max(1, min(limit, 500))
    events: list[dict[str, Any]] = []
    with _AUDIT_LOCK:
        lines = audit_path.read_text(encoding="utf-8", errors="replace").splitlines()
    for line in reversed(lines):
        if not line.strip():
            continue
        try:
            parsed = json.loads(line)
            if isinstance(parsed, dict):
                events.append(parsed)
        except json.JSONDecodeError:
            continue
        if len(events) >= bounded:
            break
    return events


# ---------------------------------------------------------------------------
# Sliding-window rate limiter (returns 429 when exceeded)
# ---------------------------------------------------------------------------
class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._overrides: dict[str, tuple[int, int]] = {}

    def set_limit(self, bucket: str, max_requests: int, window_seconds: int = 60) -> None:
        with self._lock:
            self._overrides[bucket] = (max_requests, window_seconds)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._overrides.clear()

    def check(
        self,
        key: str,
        bucket: str,
        default_limit: int,
        default_window: int = 60,
    ) -> tuple[bool, int]:
        now = time.monotonic()
        with self._lock:
            limit, window = self._overrides.get(bucket, (default_limit, default_window))
            q = self._hits[f"{bucket}:{key}"]
            cutoff = now - window
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window - (now - q[0])))
                return False, retry_after
            q.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()


def _bucket_default_limit(bucket: str) -> int:
    if bucket == "auth":
        return settings.rate_limit_auth_per_min
    if bucket == "heavy":
        return settings.rate_limit_heavy_per_min
    return settings.rate_limit_read_per_min


def rate_limit(bucket: Literal["auth", "heavy", "read"]) -> Callable[..., None]:
    """FastAPI dependency enforcing rate limits per client/actor and bucket."""

    def _dependency(request: Request) -> None:
        client_host = request.client.host if request.client else "unknown"
        auth_header = request.headers.get("authorization", "")
        actor_key = client_host
        actor_name = "anonymous"
        actor_role = "anonymous"
        if auth_header.lower().startswith("bearer "):
            try:
                user = decode_access_token(auth_header.split(" ", 1)[1])
                actor_key = f"user:{user.username}"
                actor_name = user.username
                actor_role = user.role
            except HTTPException:
                pass

        allowed, retry_after = rate_limiter.check(
            key=actor_key,
            bucket=bucket,
            default_limit=_bucket_default_limit(bucket),
        )
        if not allowed:
            record_audit_event(
                actor=actor_name,
                role=actor_role,
                action=f"{request.method} {request.url.path}",
                target=bucket,
                outcome="rate_limited_429",
                status_code=429,
                detail=f"Rate limit exceeded in '{bucket}' bucket; retry after {retry_after}s.",
            )
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded for {bucket} endpoint. Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )

    return _dependency


# ---------------------------------------------------------------------------
# FastAPI Auth + Role dependencies
# ---------------------------------------------------------------------------
def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthUser:
    """Require a valid Bearer JWT token."""
    if credentials is None or not credentials.credentials:
        record_audit_event(
            actor="anonymous",
            role="anonymous",
            action=f"{request.method} {request.url.path}",
            outcome="unauthorized_401",
            status_code=401,
            detail="Missing Bearer authentication token.",
        )
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please log in to obtain a Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_access_token(credentials.credentials)
    except HTTPException as exc:
        record_audit_event(
            actor="anonymous",
            role="anonymous",
            action=f"{request.method} {request.url.path}",
            outcome="unauthorized_401",
            status_code=401,
            detail=str(exc.detail),
        )
        raise


def require_roles(*allowed_roles: Role) -> Callable[..., AuthUser]:
    """Enforce RBAC on an endpoint; returns 403 Forbidden for wrong roles."""

    def _checker(
        request: Request,
        user: AuthUser = Depends(get_current_user),
    ) -> AuthUser:
        if user.role not in allowed_roles:
            record_audit_event(
                actor=user.username,
                role=user.role,
                action=f"{request.method} {request.url.path}",
                outcome="denied_403",
                status_code=403,
                detail=f"Role '{user.role}' denied; allowed roles: {', '.join(allowed_roles)}.",
            )
            raise HTTPException(
                status_code=403,
                detail=(
                    f"Access denied for role '{user.role}'. "
                    f"Required role: {' or '.join(allowed_roles)}."
                ),
            )
        return user

    return _checker


# ---------------------------------------------------------------------------
# Request schemas with strict input validation
# ---------------------------------------------------------------------------
class LoginRequest(BaseModel):
    """Validated login credentials payload."""

    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def _clean_username(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned.replace("_", "").replace("-", "").isalnum():
            raise ValueError("Username may only contain letters, numbers, '-' or '_'.")
        return cleaned


class RegisterRequest(BaseModel):
    """Validated self-registration payload (admin role cannot be self-assigned)."""

    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str | None = Field(default=None, max_length=64)
    role: Role = "developer"

    @field_validator("username")
    @classmethod
    def _clean_username(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned.replace("_", "").replace("-", "").isalnum():
            raise ValueError("Username may only contain letters, numbers, '-' or '_'.")
        return cleaned
