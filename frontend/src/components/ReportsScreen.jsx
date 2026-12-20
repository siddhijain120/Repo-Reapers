import { t } from "../i18n";
import { AlertMessage, ReadAloud } from "./ReadAloud";
import { useEffect, useState } from "react";
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  Loader2,
  PackageCheck,
} from "lucide-react";
import {
  downloadCompanionZip,
  downloadReproducibleZip,
  downloadUnifiedPdf,
  exportEnvironment,
  fetchReport,
  getBadgeSvgUrl,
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
  const [notice, setNotice] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [exportResult, setExportResult] = useState(null);
  const [selectedExportFile, setSelectedExportFile] = useState("Dockerfile");
  const [copiedBadge, setCopiedBadge] = useState(false);

  useEffect(() => {
    setExportResult(null);
    if (analysis?.run_id) {
      exportEnvironment(analysis.run_id)
        .then((data) => setExportResult(data))
        .catch(() => null);
    }
  }, [analysis?.run_id, recoveryResult]);

  if (!analysis) {
    return (
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center text-xs text-[var(--text-muted)]">
        {t("analyzeARepositoryFirstToUnlock")}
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
    setNotice(null);
    try {
      const res = await fn();
      if (res?.filename) {
        setNotice({ key: "downloadedFromBackend", filename: res.filename });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("downloadFailed"));
    } finally {
      setBusyKey("");
    }
  };

  const handleJsonDownload = async () => {
    setBusyKey("json");
    setErrorMsg("");
    setNotice(null);
    try {
      const backendReport = await fetchReport(analysis.run_id).catch(() => null);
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
      setNotice({ key: "downloadedStructuredJSONRecoveryReport" });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("jsonExportFailed"));
    } finally {
      setBusyKey("");
    }
  };

  const verifiedCmd =
    recoveryResult?.command ||
    executeResult?.command ||
    analysis.candidate_entry_points?.[0]?.command;

  const setupCommands = [
    analysis.repo_url && `git clone ${analysis.repo_url}`,
    ...(analysis.languages?.includes("python") ? ["python -m venv .venv"] : []),
    analysis.detected_config_files?.includes("requirements.txt") && "pip install -r requirements.txt",
    analysis.detected_config_files?.includes("package.json") &&
      (analysis.detected_config_files.includes("package-lock.json") ? "npm ci" : "npm install"),
    verifiedCmd,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              {t("reportsExports")}
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              {analysis.repo_name}
            </h2>
            <p className="font-mono text-xs text-[var(--text-muted)]">
              {t("runID")} {analysis.run_id}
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
                ? t("verifiedReady")
                : t("reportReady338")
            }
          />
        </div>

        <ReadAloud auto text={t("reportSummary", analysis.repo_name,
          recoveryResult?.verified || executeResult?.execution_status === "success" ? t("verifiedReady") : t("reportReady"),
          t("completeRecoverySetupReport"))} />
        {notice && (
          <div className="mt-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber)]">
            <span role="status">{t(notice.key, notice.filename)}</span>
            <ReadAloud auto text={t(notice.key, notice.filename)} />
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-xs text-[var(--accent-red)]">
            <AlertMessage message={errorMsg} />
          </div>
        )}

        {/* Export Cards Grid: Unified AI PDF + Companion ZIP + JSON Report */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Card 1: Unified Complete Recovery & Setup Report PDF */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--accent-lime-border)] bg-[var(--bg-inset)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
                  <FileText className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-lime)]">
                  {t("aiPDF")}
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-[var(--text-primary)]">
                {t("completeRecoverySetupReport")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {t("oneUnifiedAIWrittenReportCombining")}
              </p>
            </div>
            <button
              type="button"
              disabled={busyKey === "unified-pdf"}
              onClick={() =>
                handleAction("unified-pdf", () =>
                  downloadUnifiedPdf(analysis.run_id, context)
                )
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
            >
              {busyKey === "unified-pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {t("downloadCompleteReportPDF")}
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
                {t("companionZIP")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {t("bundleContainingPatchedConfigurationFilesSetup")}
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
              {t("downloadCompanionZIP")}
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
                {t("jsonReport")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {t("machineReadableExportAssembledFrom")}{" "}
                <code className="font-mono">/api/report/{analysis.run_id}</code>{" "}
                {t("forCICDOrTeammateHandoff")}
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
              {t("downloadJSONReport")}
            </button>
          </div>
        </div>

        {/* Setup Commands Quick Preview */}
        {setupCommands.length > 0 && <div className="mt-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
          <div className="mb-2 font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            {t("commands")}
          </div>
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-primary)]">
{setupCommands.join("\n")}
          </pre>
        </div>}

        {/* R3: Reproducible Environment Export (Dockerfile, lockfile, devcontainer.json, Codespaces, Badge) */}
        <div className="mt-5 space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 sm:p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                <PackageCheck className="h-4 w-4 text-[var(--accent-lime)]" />
                <span>{t("reproducibleEnvironmentExportDevContainersSpec")}</span>
                {(recoveryResult?.verified || executeResult?.execution_status === "success" || exportResult?.run_succeeded) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-lime)]">
                    <CheckCircle2 className="h-3 w-3" />
                    {t("runsSuccessfully")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[var(--text-muted)]">
                {t("export")} <code className="font-mono">Dockerfile</code>,{" "}
                <code className="font-mono">requirements.txt</code> {t("lockFile")}{" "}
                <code className="font-mono">.devcontainer/devcontainer.json</code>{t("andOneClickCodespacesLaunchInstructions")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyKey === "r3-export"}
                onClick={() =>
                  handleAction("r3-export", async () => {
                    const data = await exportEnvironment(analysis.run_id);
                    setExportResult(data);
                    setNotice({ key: "exportReady" });
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-lime)] px-3.5 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
              >
                {busyKey === "r3-export" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PackageCheck className="h-3.5 w-3.5" />
                )}
                {t("generateExportFiles")}
              </button>
              <button
                type="button"
                disabled={busyKey === "r3-zip"}
                onClick={() =>
                  handleAction("r3-zip", () => downloadReproducibleZip(analysis.run_id))
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {busyKey === "r3-zip" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {t("downloadLaptopBundleZip")}
              </button>
            </div>
          </div>

          {exportResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={exportResult.links?.codespaces_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-info-border)] bg-[var(--accent-info-soft)] px-3 py-1.5 font-semibold text-[var(--accent-info)] hover:opacity-90"
                >
                  {t("openInGitHubCodespaces")}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={exportResult.links?.vscode_devcontainer_url}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  {t("openInVSCodeDevContainer")}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-muted)]">{t("verifiedStatusBadge")}</span>
                  <img
                    src={getBadgeSvgUrl(analysis.run_id)}
                    alt={t("envixBadgeFor", analysis.repo_name)}
                    className="h-5"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(exportResult.badge_markdown || "");
                    setCopiedBadge(true);
                    setTimeout(() => setCopiedBadge(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  {copiedBadge ? (
                    <Check className="h-3 w-3 text-[var(--accent-lime)]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedBadge ? t("copiedMarkdown") : t("copyBadgeMarkdown")}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(exportResult.exported_file_names || []).map((fname) => (
                  <button
                    key={fname}
                    type="button"
                    onClick={() => setSelectedExportFile(fname)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                      selectedExportFile === fname
                        ? "border-[var(--accent-lime)] bg-[var(--accent-lime-soft)] font-semibold text-[var(--accent-lime)]"
                        : "border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {fname}
                  </button>
                ))}
              </div>

              {exportResult.files?.[selectedExportFile] && (
                <div className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-2">
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {selectedExportFile}
                    </span>
                  </div>
                  <pre className="max-h-56 overflow-auto p-3.5 font-mono text-[11px] text-[var(--text-primary)]">
                    {exportResult.files[selectedExportFile]}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
