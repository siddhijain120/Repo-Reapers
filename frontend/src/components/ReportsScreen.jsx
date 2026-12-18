import { useState } from "react";
import {
  Archive,
  Download,
  FileJson,
  FileText,
  Loader2,
  Terminal,
} from "lucide-react";
import {
  downloadCompanionZip,
  downloadFixPdf,
  downloadSetupPdf,
  fetchReport,
} from "../api/client";
import { StatusBadge } from "./StatusBadge";

function downloadJsonBlob(reportObj, repoName) {
  const slug = (repoName || "envix-report").replaceAll("/", "_");
  const blob = new Blob([JSON.stringify(reportObj, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug}-report.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ReportsScreen({
  analysis,
  prepareResult,
  executeResult,
  diagnosisResult,
  recoveryResult,
  recoveryAttempts,
}) {
  const [busyKey, setBusyKey] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  if (!analysis) {
    return (
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center text-xs text-[var(--text-muted)]">
        Analyze a repository first to unlock Fix Report PDF, Setup &amp; Run
        Commands PDF, Companion ZIP, and JSON exports.
      </div>
    );
  }

  const context = {
    repoName: analysis.repo_name,
    analysis,
    prepare: prepareResult,
    execute: executeResult,
    diagnosis: diagnosisResult,
    recovery: recoveryResult,
  };

  const handleAction = async (key, fn) => {
    setBusyKey(key);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fn();
      if (res?.isFallback) {
        setNotice(res.fallbackReason);
      } else if (res?.filename) {
        setNotice(`Downloaded ${res.filename} from backend.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Download failed");
    } finally {
      setBusyKey("");
    }
  };

  const handleJsonDownload = async () => {
    setBusyKey("json");
    setErrorMsg("");
    setNotice("");
    try {
      let backendReport = null;
      if (!analysis.isDemo && !analysis.isFallback) {
        backendReport = await fetchReport(analysis.run_id).catch(() => null);
      }
      const payload = backendReport || {
        run_id: analysis.run_id,
        repo_name: analysis.repo_name,
        analysis,
        prepare: prepareResult || null,
        execution: executeResult || null,
        diagnosis: diagnosisResult || null,
        recovery: recoveryResult || null,
        attempts: recoveryAttempts || [],
      };
      downloadJsonBlob(payload, analysis.repo_name);
      setNotice("Downloaded structured JSON recovery report.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "JSON export failed");
    } finally {
      setBusyKey("");
    }
  };

  const verifiedCmd =
    recoveryResult?.command ||
    executeResult?.command ||
    analysis.candidate_entry_points?.[0]?.command ||
    "python app.py";

  const pyVer =
    analysis.python_version?.declared ||
    analysis.python_version?.inferred ||
    "3.11";

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              Reports &amp; Exports
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              {analysis.repo_name}
            </h2>
            <p className="font-mono text-xs text-[var(--text-muted)]">
              Run ID: {analysis.run_id}
            </p>
          </div>
          <StatusBadge
            status={
              recoveryResult?.verified || executeResult?.execution_status === "success"
                ? "verified"
                : "detected"
            }
            label={
              recoveryResult?.verified
                ? "verified & ready"
                : "report ready"
            }
          />
        </div>

        {notice && (
          <div className="mt-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber)]">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-xs text-[var(--accent-red)]">
            {errorMsg}
          </div>
        )}

        {/* Export Cards Grid: Two PDF Reports + Companion ZIP + JSON Report */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Card 1: Fix Report PDF */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
                  <FileText className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  PDF
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--text-primary)]">
                Fix Report
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Documents the detected root cause, sanitized log evidence,
                approved code diff, and verification exit code.
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey === "fix-pdf"}
              onClick={() =>
                handleAction("fix-pdf", () =>
                  downloadFixPdf(analysis.run_id, context)
                )
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
            >
              {busyKey === "fix-pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Fix Report (PDF)
            </button>
          </div>

          {/* Card 2: Setup & Run Commands Report PDF */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
                  <Terminal className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  PDF
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--text-primary)]">
                Setup &amp; Run Commands Report
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Step-by-step commands to clone, create a virtual environment,
                install dependencies, and launch the project cleanly.
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey === "setup-pdf"}
              onClick={() =>
                handleAction("setup-pdf", () =>
                  downloadSetupPdf(analysis.run_id, context)
                )
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
            >
              {busyKey === "setup-pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Setup Report (PDF)
            </button>
          </div>

          {/* Card 3: Companion ZIP */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--accent-info)]">
                  <Archive className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  ZIP
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--text-primary)]">
                Companion ZIP
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Bundle containing patched configuration files, setup script
                commands, and the complete recovery report JSON.
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey === "zip"}
              onClick={() =>
                handleAction("zip", () =>
                  downloadCompanionZip(analysis.run_id, context)
                )
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              {busyKey === "zip" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Companion ZIP
            </button>
          </div>

          {/* Card 4: JSON Report */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--accent-amber)]">
                  <FileJson className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  JSON
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--text-primary)]">
                JSON Report
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Machine-readable export assembled from{" "}
                <code className="font-mono">/api/report/{analysis.run_id}</code>{" "}
                for CI/CD or teammate handoff.
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey === "json"}
              onClick={handleJsonDownload}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              {busyKey === "json" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download JSON Report
            </button>
          </div>
        </div>

        {/* Setup Commands Quick Preview */}
        <div className="mt-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
          <div className="mb-2 font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            Setup &amp; Run Commands Preview (Python {pyVer})
          </div>
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-primary)]">
{`git clone ${analysis.repo_url || "https://github.com/owner/repo"}
python -m venv .venv
pip install -r requirements.txt
${verifiedCmd}`}
          </pre>
        </div>
      </div>
    </div>
  );
}
