# Envix — AI-Powered Developer Environment Recovery Platform

**Team Code:** `HWA26-FNF6`

Envix analyzes public GitHub repositories and `.zip` project archives, reproduces dependency installation and runtime failures inside isolated Docker containers, diagnoses root causes using Groq AI, verifies user-approved fixes, and exports reproducible environments (`Dockerfile`, lockfiles, `devcontainer.json`, and a unified AI-written PDF report).

---

## Architecture Overview

```text
+-----------------------------------------------------------------------+
|  Frontend (React + Vite + Tailwind CSS + i18n: EN / TE / HI)          |
|  - Auth (Admin / User) & Onboarding Tour (5 steps)                    |
|  - One-Click GitHub/ZIP Scan -> Review Fix -> Reports & Ask Envix AI  |
|  - Web Speech API Read-Aloud (en-IN, te-IN, hi-IN)                    |
+-----------------------------------+-----------------------------------+
                                    | HTTP / JSON + JWT + Rate Limits
                                    v
+-----------------------------------------------------------------------+
|  Backend (FastAPI + Python 3.13 + SQLite)                             |
|  - security.py: scrypt hashing, JWT, RBAC (403), rate limit (429)     |
|  - database.py: SQLite (workspace/_audit/envix.db) for users & runs   |
|  - repository_analyzer.py: URL/ZIP validation, static scan (no exec)  |
|  - compatibility.py / environment_builder.py / docker_runner.py       |
|  - groq_assistant.py / version_resolver.py / recovery_orchestrator.py |
|  - reports/generator.py (ReportLab PDF/ZIP) & env_exporter.py         |
+-----------------------------------+-----------------------------------+
                                    | Docker SDK (non-privileged)
                                    v
+-----------------------------------------------------------------------+
|  Isolated Docker Sandbox                                              |
|  - Allowlisted slim images (python:3.9-3.13-slim, node:18/20/22-slim) |
|  - No host mounts, no host secrets, network_disabled=True at runtime  |
|  - CPU, memory, PID, and timeout limits + automatic container cleanup |
+-----------------------------------------------------------------------+
```

---

## Prerequisites
- **Python** 3.11+ (tested on Python 3.13.7)
- **Node.js** 18+ and `npm`
- **Git** CLI
- **Docker Desktop** (running for sandboxed build/execution)

---

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | Optional (for AI) | Groq API key for diagnosis, PDF narrative, and Ask Envix chat |
| `GROQ_MODEL` | Optional | Model name (default: `openai/gpt-oss-20b` / `openai/gpt-oss-120b`) |
| `ENVIX_JWT_SECRET` | Yes (for Auth) | Secret key for signing JWT session tokens |
| `ENVIX_ADMIN_PASSWORD` | Yes (for Admin) | Password for built-in `admin` account |
| `ENVIX_DEV_PASSWORD` | Yes (for User) | Password for built-in `developer` account |
| `ENVIX_VIEWER_PASSWORD` | Optional | Password for built-in `viewer` account |
| `CORS_ORIGINS` | Yes | Allowed frontend origins (default: `http://localhost:5173,http://127.0.0.1:5173`) |
| `ENVIX_RATE_LIMIT_AUTH` | Optional | Auth requests/min limit (default: `10`) |
| `ENVIX_RATE_LIMIT_HEAVY` | Optional | Heavy analyze/Docker requests/min limit (default: `12`) |
| `ENVIX_RATE_LIMIT_READ` | Optional | Read requests/min limit (default: `60`) |

---

## One-Command Startup (Windows PowerShell)

```powershell
.\start.ps1
```

Or start manually in two terminals:

**1. Backend (FastAPI):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

**2. Frontend (React + Vite):**
```powershell
npm.cmd --prefix frontend install
npm.cmd --prefix frontend run dev -- --port 5173
```

Open **`http://127.0.0.1:5173/`** in your browser.

---

## Automated Tests

**Run full backend test suite (91 tests):**
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

**Run frontend production build check:**
```powershell
npm.cmd --prefix frontend run build
```
