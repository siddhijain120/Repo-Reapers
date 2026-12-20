import { t, getLanguage } from "../i18n";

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
      formatApiError(payload, response.status, t("request", response.status))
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
      formatApiError(payload, response.status, t("request", response.status))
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
  if (getLanguage() !== "en") {
    const key = { 401: "loginError", 403: "roleDenied", 409: "userExists", 422: "invalid", 429: "limit" }[status];
    if (key) return t(key);
    return t("request", status);
  }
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
    throw new Error(t("request", response.status));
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
        t("request", response.status)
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
        t("request", response.status)
      )
    );
  }

  return payload;
}

/** Analyze the uploaded project on the server. */
export async function analyzeZipArchive(file) {
  if (!file) {
    throw new Error(t("pleaseSelectOrDropAZip"));
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze/zip`, {
      method: "POST",
      headers: authHeaders(),
      body: formData,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        formatApiError(
          payload,
          response.status,
          t("request", response.status)
        )
      );
    }
    return payload;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        t("network")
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
        t("request", response.status)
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
        t("request", response.status)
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
        t("request", response.status)
      )
    );
  }

  return payload;
}

/**
 * Apply an approved fix and retry building/running inside Docker.
 */
export async function recoverProject({
  runId,
  approved,
  proposedFiles = [],
  command = "",
}) {
  if (!approved) {
    throw new Error(t("roleDenied"));
  }

  const primaryFile =
    Array.isArray(proposedFiles) && proposedFiles.length > 0
      ? proposedFiles[0]
      : null;

  if (!primaryFile?.filename) {
    throw new Error(t("noCodeFixHasBeenGenerated"));
  }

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

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      formatApiError(
        payload,
        response.status,
        t("request", response.status)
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
}

/**
 * Fetch recovery attempts for a given run_id.
 */
export async function fetchRecoveryAttempts(runId) {
    const response = await fetch(
      `${API_BASE_URL}/api/recovery/${encodeURIComponent(runId)}/attempts`,
      {
        method: "GET",
        headers: authHeaders({ Accept: "application/json" }),
      }
    );

    if (!response.ok) {
      throw new Error(t("request", response.status));
    }

    return response.json();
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
        t("request", response.status)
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
        t("request", response.status)
      )
    );
  }

  return payload;
}

async function downloadArtifact(runId, context, route, suffix) {
  const slug = (context.repoName || runId || "envix").replaceAll("/", "_");
  const filename = slug + "-" + suffix;
  const response = await fetch(
    `${API_BASE_URL}/api/report/${encodeURIComponent(runId)}/${route}`,
    { method: "GET", headers: authHeaders() }
  );
  if (!response.ok) throw new Error(t("request", response.status));
  triggerBlobDownload(await response.blob(), filename);
  return { filename };
}

export const downloadUnifiedPdf = (id, context = {}) =>
  downloadArtifact(id, context, "pdf", "envix-report.pdf");
export const downloadFixPdf = (id, context = {}) =>
  downloadArtifact(id, context, "pdf/fix", "fix-report.pdf");
export const downloadSetupPdf = (id, context = {}) =>
  downloadArtifact(id, context, "pdf/setup", "setup-report.pdf");
export const downloadCompanionZip = (id, context = {}) =>
  downloadArtifact(id, context, "zip", "companion.zip");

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
        t("request", response.status)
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
        t("request", response.status)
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
        t("request", response.status)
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
        t("request", response.status)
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
        t("request", response.status)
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
        t("request", response.status)
      )
    );
  }
  return payload;
}
