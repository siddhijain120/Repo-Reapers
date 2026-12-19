import {
  buildFallbackAttempts,
  buildFallbackRecoveryResult,
  buildFallbackZipAnalysis,
  generateSimplePdfBlob,
  generateSimpleZipBlob,
} from "./mockFixtures";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "envix-auth-token";
const USER_STORAGE_KEY = "envix-auth-user";

export function getStoredAuth() {
  try {
    const token = sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
    const rawUser = sessionStorage.getItem(USER_STORAGE_KEY);
    const user = rawUser ? JSON.parse(rawUser) : null;
    return { token, user };
  } catch {
    return { token: "", user: null };
  }
}

export function setStoredAuth(token, user) {
  try {
    if (token && user) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function authHeaders(extra = {}) {
  const { token } = getStoredAuth();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

export async function loginUser(username, password) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ username, password }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(payload, response.status, `Login failed with HTTP ${response.status}`)
    );
  }

  setStoredAuth(payload.access_token, payload.user);
  return payload;
}

export async function registerUser({ username, password, displayName, role }) {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      username,
      password,
      display_name: displayName || null,
      role,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(payload, response.status, `Registration failed with HTTP ${response.status}`)
    );
  }

  setStoredAuth(payload.access_token, payload.user);
  return payload;
}

export function logoutAuthSession() {
  setStoredAuth("", null);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatApiError(payload, status, fallback) {
  const detail = payload?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        if (typeof item === "string") return item;
        const loc = Array.isArray(item?.loc) ? item.loc.slice(-1)[0] : "";
        const msg = item?.msg || JSON.stringify(item);
        return loc ? `${loc}: ${msg}` : msg;
      })
      .join(" • ");
  }
  if (detail && typeof detail === "object") {
    return detail.message || JSON.stringify(detail);
  }
  return fallback || `Request failed with HTTP ${status}`;
}

/**
 * Fetch real-time health status from the Envix FastAPI backend.
 */
export async function fetchHealth() {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Backend returned HTTP ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch real local system information (OS, CPU, RAM, Python, Git, Docker).
 */
export async function fetchSystemInfo() {
  const response = await fetch(`${API_BASE_URL}/api/system-info`, {
    method: "GET",
    headers: authHeaders({ Accept: "application/json" }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `System info endpoint returned HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Clone and statically analyze a public GitHub repository.
 */
export async function analyzeRepository(repoUrl) {
  const response = await fetch(`${API_BASE_URL}/api/analyze`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    }),
    body: JSON.stringify({ repo_url: repoUrl }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Analysis failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Upload and analyze a local ZIP archive.
 * Calls POST /api/analyze/zip; if that route is not yet merged (404/405/501),
 * returns an explicitly flagged preview fixture from mockFixtures.js.
 */
export async function analyzeZipArchive(file) {
  if (!file) {
    throw new Error("Please select a .zip archive first.");
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze/zip`, {
      method: "POST",
      headers: authHeaders(),
      body: formData,
    });

    if (response.status === 404 || response.status === 405 || response.status === 501) {
      return buildFallbackZipAnalysis(file);
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        formatApiError(
          payload,
          response.status,
          `ZIP analysis failed with HTTP ${response.status}`
        )
      );
    }
    return payload;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Unable to reach Envix backend on port 8000 for ZIP upload."
      );
    }
    throw err;
  }
}

/**
 * Prepare an isolated Docker environment and run approved dependency installation.
 */
export async function prepareEnvironment({ runId, approved, pythonVersion }) {
  const response = await fetch(`${API_BASE_URL}/api/prepare`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    }),
    body: JSON.stringify({
      run_id: runId,
      approved,
      python_version: pythonVersion || null,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Environment preparation failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Execute the confirmed project command inside its prepared Docker container.
 */
export async function executeProject({
  runId,
  command,
  approved,
  timeoutSeconds,
}) {
  const response = await fetch(`${API_BASE_URL}/api/execute`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    }),
    body: JSON.stringify({
      run_id: runId,
      command,
      approved,
      timeout_seconds: Number(timeoutSeconds) || 30,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Execution failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Request Groq AI root-cause diagnosis and proposed fixes from sanitized logs.
 */
export async function explainWithAI(runId) {
  const response = await fetch(`${API_BASE_URL}/api/ai/explain`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    }),
    body: JSON.stringify({ run_id: runId }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `AI diagnosis failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Apply an approved fix and retry building/running inside Docker.
 * Calls POST /api/recover; if not merged yet (404/405/501), returns an explicitly
 * flagged local preview fixture instead of failing silently.
 */
export async function recoverProject({
  runId,
  approved,
  proposedFiles = [],
  command = "",
  attemptNumber = 1,
}) {
  if (!approved) {
    throw new Error("Explicit user approval is required before applying a fix.");
  }

  const primaryFile =
    Array.isArray(proposedFiles) && proposedFiles.length > 0
      ? proposedFiles[0]
      : null;

  if (!primaryFile?.filename) {
    throw new Error("No proposed file fix was provided to apply.");
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/recover`, {
      method: "POST",
      headers: authHeaders({
        "Content-Type": "application/json",
        Accept: "application/json",
      }),
      body: JSON.stringify({
        run_id: runId,
        filename: primaryFile.filename,
        proposed_content: primaryFile.proposed_content ?? "",
        approved: true,
        command: command || null,
      }),
    });

    if (response.status === 404 || response.status === 405 || response.status === 501) {
      return buildFallbackRecoveryResult({
        runId,
        attemptNumber,
        command: command || "python app.py",
        proposedFiles,
      });
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        formatApiError(
          payload,
          response.status,
          `Recovery failed with HTTP ${response.status}`
        )
      );
    }

    const verified = Boolean(
      payload.verified ??
        (payload.status === "completed" ||
          payload.exec_exit_code === 0 ||
          (payload.install_status === "success" && !payload.exec_status))
    );

    return {
      ...payload,
      verified,
      exit_code:
        payload.exec_exit_code !== null && payload.exec_exit_code !== undefined
          ? payload.exec_exit_code
          : payload.install_exit_code ?? null,
      stdout: payload.execution?.stdout ?? payload.stdout ?? "",
      stderr:
        payload.execution?.stderr ??
        payload.stderr ??
        payload.error_details ??
        "",
      install_logs: payload.prepare?.logs ?? payload.install_logs ?? "",
      duration_seconds:
        payload.execution?.duration_seconds ?? payload.duration_seconds ?? null,
    };
  } catch (err) {
    if (err instanceof TypeError) {
      return buildFallbackRecoveryResult({
        runId,
        attemptNumber,
        command: command || "python app.py",
        proposedFiles,
      });
    }
    throw err;
  }
}

/**
 * Fetch recovery attempts for a given run_id.
 */
export async function fetchRecoveryAttempts(runId, localAttempts = []) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/recovery/${encodeURIComponent(runId)}/attempts`,
      {
        method: "GET",
        headers: authHeaders({ Accept: "application/json" }),
      }
    );

    if (response.status === 404 || response.status === 405 || response.status === 501) {
      return buildFallbackAttempts(runId, localAttempts);
    }

    if (!response.ok) {
      throw new Error(`Attempts endpoint returned HTTP ${response.status}`);
    }

    return response.json();
  } catch (err) {
    if (err instanceof TypeError) {
      return buildFallbackAttempts(runId, localAttempts);
    }
    throw err;
  }
}

/**
 * Fetch assembled JSON recovery report for a run_id.
 */
export async function fetchReport(runId) {
  const response = await fetch(
    `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}`,
    {
      method: "GET",
      headers: authHeaders({ Accept: "application/json" }),
    }
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Report lookup failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Ask Envix AI Mentor a question about the analyzed repository.
 */
export async function chatAboutRun({ runId, question, history = [] }) {
  const response = await fetch(`${API_BASE_URL}/api/ai/chat`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    }),
    body: JSON.stringify({
      run_id: runId,
      question,
      history,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `AI chat failed with HTTP ${response.status}`
      )
    );
  }

  return payload;
}

/**
 * Download unified AI-enriched Complete Recovery & Setup Report PDF (GET /api/report/{run_id}/pdf).
 */
export async function downloadUnifiedPdf(runId, context = {}) {
  const slug = (context.repoName || runId || "envix").replaceAll("/", "_");
  const filename = `${slug}-envix-report.pdf`;

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}/pdf`,
      { method: "GET", headers: authHeaders() }
    );

    if (response.ok) {
      const blob = await response.blob();
      triggerBlobDownload(blob, filename);
      return { filename, isFallback: false };
    }

    if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
      throw new Error(`Report PDF failed with HTTP ${response.status}`);
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  const cmd =
    context.recovery?.command ||
    context.execute?.command ||
    context.analysis?.candidate_entry_points?.[0]?.command ||
    "python app.py";
  const lines = [
    `Repository: ${context.repoName || "Unknown"}`,
    `Root Cause: ${context.diagnosis?.root_cause || "No diagnosis recorded"}`,
    `Suggested Fix: ${context.diagnosis?.suggested_fix || "N/A"}`,
    `Startup Command: ${cmd}`,
    `Outcome: ${context.recovery?.verified ? "Verified Working" : "In Progress"}`,
  ];
  const blob = generateSimplePdfBlob("Envix - Complete Recovery & Setup Report", lines);
  triggerBlobDownload(blob, filename);
  return {
    filename,
    isFallback: true,
    fallbackReason: "Backend PDF route unavailable — downloaded local preview PDF.",
  };
}

/**
 * Download Fix Report PDF (GET /api/report/{run_id}/pdf/fix).
 * Falls back cleanly to a locally generated preview PDF if route is not merged yet.
 */
export async function downloadFixPdf(runId, context = {}) {
  const slug = (context.repoName || runId || "envix").replaceAll("/", "_");
  const filename = `${slug}-fix-report.pdf`;

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}/pdf/fix`,
      { method: "GET", headers: authHeaders() }
    );

    if (response.ok) {
      const blob = await response.blob();
      triggerBlobDownload(blob, filename);
      return { filename, isFallback: false };
    }

    if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
      throw new Error(`Fix PDF failed with HTTP ${response.status}`);
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  const lines = [
    `Repository: ${context.repoName || "Unknown"}`,
    `Run ID: ${runId}`,
    `Generated: ${new Date().toISOString()}`,
    "------------------------------------------------------------",
    `Root Cause: ${context.diagnosis?.root_cause || "Not diagnosed yet"}`,
    `Affected Component: ${context.diagnosis?.affected_component || "N/A"}`,
    `Suggested Fix: ${context.diagnosis?.suggested_fix || "N/A"}`,
    `Why It Works: ${context.diagnosis?.why_fix_works || "N/A"}`,
    "------------------------------------------------------------",
    `Recovery Status: ${context.recovery?.execution_status || context.execute?.execution_status || "Pending"}`,
    `Exit Code: ${context.recovery?.exit_code ?? context.execute?.exit_code ?? "N/A"}`,
    "Note: Generated locally because GET /api/report/{run_id}/pdf/fix is not merged yet.",
  ];
  const blob = generateSimplePdfBlob("Envix - Fix Report (Local Preview)", lines);
  triggerBlobDownload(blob, filename);
  return {
    filename,
    isFallback: true,
    fallbackReason:
      "Backend route GET /api/report/{run_id}/pdf/fix returned 404 — downloaded a local preview PDF instead.",
  };
}

/**
 * Download Setup & Run Commands Report PDF (GET /api/report/{run_id}/pdf/setup).
 */
export async function downloadSetupPdf(runId, context = {}) {
  const slug = (context.repoName || runId || "envix").replaceAll("/", "_");
  const filename = `${slug}-setup-report.pdf`;

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}/pdf/setup`,
      { method: "GET", headers: authHeaders() }
    );

    if (response.ok) {
      const blob = await response.blob();
      triggerBlobDownload(blob, filename);
      return { filename, isFallback: false };
    }

    if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
      throw new Error(`Setup PDF failed with HTTP ${response.status}`);
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  const pyVer =
    context.analysis?.python_version?.declared ||
    context.analysis?.python_version?.inferred ||
    "3.11";
  const cmd =
    context.recovery?.command ||
    context.execute?.command ||
    context.analysis?.candidate_entry_points?.[0]?.command ||
    "python app.py";

  const lines = [
    `Repository: ${context.repoName || "Unknown"}`,
    `Run ID: ${runId}`,
    `Base Python: ${pyVer}`,
    "------------------------------------------------------------",
    "1. Clone Repository:",
    `   git clone ${context.analysis?.repo_url || "<repo-url>"}`,
    "2. Create Virtual Environment:",
    "   python -m venv .venv",
    "3. Install Dependencies:",
    "   pip install -r requirements.txt",
    "4. Run Verified Project Command:",
    `   ${cmd}`,
    "------------------------------------------------------------",
    "Note: Generated locally because GET /api/report/{run_id}/pdf/setup is not merged yet.",
  ];
  const blob = generateSimplePdfBlob(
    "Envix - Setup & Run Commands Report (Local Preview)",
    lines
  );
  triggerBlobDownload(blob, filename);
  return {
    filename,
    isFallback: true,
    fallbackReason:
      "Backend route GET /api/report/{run_id}/pdf/setup returned 404 — downloaded a local preview PDF instead.",
  };
}

/**
 * Download Companion ZIP (GET /api/report/{run_id}/zip).
 */
export async function downloadCompanionZip(runId, context = {}) {
  const slug = (context.repoName || runId || "envix").replaceAll("/", "_");
  const filename = `${slug}-companion.zip`;

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}/zip`,
      { method: "GET", headers: authHeaders() }
    );

    if (response.ok) {
      const blob = await response.blob();
      triggerBlobDownload(blob, filename);
      return { filename, isFallback: false };
    }

    if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
      throw new Error(`Companion ZIP failed with HTTP ${response.status}`);
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  const files = [
    {
      name: "envix-report.json",
      content: JSON.stringify(
        {
          run_id: runId,
          repo_name: context.repoName,
          analysis: context.analysis || null,
          prepare: context.prepare || null,
          execution: context.execute || null,
          diagnosis: context.diagnosis || null,
          recovery: context.recovery || null,
        },
        null,
        2
      ),
    },
    {
      name: "SETUP_COMMANDS.txt",
      content: [
        `# Setup & Run Commands for ${context.repoName || runId}`,
        `git clone ${context.analysis?.repo_url || ""}`,
        "python -m venv .venv",
        "pip install -r requirements.txt",
        context.recovery?.command ||
          context.execute?.command ||
          context.analysis?.candidate_entry_points?.[0]?.command ||
          "python app.py",
      ].join("\n"),
    },
  ];

  for (const pf of context.diagnosis?.proposed_files || []) {
    if (pf?.filename && pf?.proposed_content) {
      files.push({
        name: `proposed_fixes/${pf.filename}`,
        content: pf.proposed_content,
      });
    }
  }

  const blob = generateSimpleZipBlob(files);
  triggerBlobDownload(blob, filename);
  return {
    filename,
    isFallback: true,
    fallbackReason:
      "Backend route GET /api/report/{run_id}/zip returned 404 — downloaded a local preview ZIP instead.",
  };
}

/**
 * R3: Generate or fetch reproducible Dockerfile, lockfile, and devcontainer.json export.
 */
export async function exportEnvironment(runId) {
  const response = await fetch(
    `${API_BASE_URL}/api/export/${encodeURIComponent(runId)}`,
    {
      method: "POST",
      headers: authHeaders({ Accept: "application/json" }),
    }
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Environment export failed with HTTP ${response.status}`
      )
    );
  }
  return payload;
}

/**
 * R3: Download self-contained reproducible environment ZIP for another laptop / Codespaces.
 */
export async function downloadReproducibleZip(runId) {
  const response = await fetch(
    `${API_BASE_URL}/api/export/${encodeURIComponent(runId)}/zip`,
    {
      method: "GET",
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Reproducible ZIP download failed with HTTP ${response.status}`
      )
    );
  }
  const blob = await response.blob();
  const filename = `${runId}-reproducible-env.zip`;
  triggerBlobDownload(blob, filename);
  return { filename, isFallback: false };
}

/**
 * R3: Fetch history of fixed & verified repositories with links from backend.
 */
export async function fetchRepoHistory() {
  const response = await fetch(`${API_BASE_URL}/api/history`, {
    method: "GET",
    headers: authHeaders({ Accept: "application/json" }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `History endpoint returned HTTP ${response.status}`
      )
    );
  }
  return payload;
}

export function getBadgeSvgUrl(runId) {
  return `${API_BASE_URL}/api/badge/${encodeURIComponent(runId)}.svg`;
}

/**
 * R4: Fetch admin-only audit log entries (returns 403 for developer/viewer).
 */
export async function fetchAuditLog(limit = 50) {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/audit?limit=${limit}`,
    {
      method: "GET",
      headers: authHeaders({ Accept: "application/json" }),
    }
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Audit log returned HTTP ${response.status}`
      )
    );
  }
  return payload;
}

/**
 * R4: Fetch sandbox isolation policy and rate-limit configuration.
 */
export async function fetchSandboxPolicy() {
  const response = await fetch(`${API_BASE_URL}/api/admin/sandbox-policy`, {
    method: "GET",
    headers: authHeaders({ Accept: "application/json" }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Sandbox policy returned HTTP ${response.status}`
      )
    );
  }
  return payload;
}

/**
 * R4: Admin-only critical action: purge a workspace run directory.
 */
export async function purgeWorkspaceRun(runId) {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/runs/${encodeURIComponent(runId)}`,
    {
      method: "DELETE",
      headers: authHeaders({ Accept: "application/json" }),
    }
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        `Run deletion returned HTTP ${response.status}`
      )
    );
  }
  return payload;
}
