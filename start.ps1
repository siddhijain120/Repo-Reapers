# Envix (HWA26-FNF6) — One-Command Startup Script (Windows PowerShell)
param(
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Envix (HWA26-FNF6)..." -ForegroundColor Green

if (-not (Test-Path "$Root\backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment in backend\.venv..."
    python -m venv "$Root\backend\.venv"
}

if (-not $SkipInstall) {
    Write-Host "Installing backend dependencies..."
    & "$Root\backend\.venv\Scripts\pip.exe" install -r "$Root\backend\requirements.txt"
    if (-not (Test-Path "$Root\frontend\node_modules")) {
        Write-Host "Installing frontend dependencies..."
        npm.cmd --prefix "$Root\frontend" install
    }
}

if (-not (Test-Path "$Root\backend\.env")) {
    Copy-Item "$Root\backend\.env.example" "$Root\backend\.env"
    Write-Host "Created backend\.env from .env.example. Add your GROQ_API_KEY and auth passwords before signing in." -ForegroundColor Yellow
}

Write-Host "Launching FastAPI backend on http://127.0.0.1:8000 ..."
Start-Process -FilePath "$Root\backend\.venv\Scripts\uvicorn.exe" -ArgumentList "app.main:app --host 127.0.0.1 --port 8000" -WorkingDirectory "$Root\backend"

Write-Host "Launching React/Vite frontend on http://127.0.0.1:5173 ..."
Start-Process -FilePath "npm.cmd" -ArgumentList "--prefix `"$Root\frontend`" run dev -- --port 5173" -WorkingDirectory "$Root"

Write-Host "Envix is starting! Open http://127.0.0.1:5173 in your browser." -ForegroundColor Cyan
