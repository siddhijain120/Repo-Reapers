import { t } from "../i18n";
import { AlertMessage } from "./ReadAloud";
import { useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileArchive,
  Github,
  Loader2,
  SlidersHorizontal,
  Upload,
} from "lucide-react";

const PYTHON_VERSIONS = [
  { value: "", label: "autoDetectDefault311" },
  { value: "3.9", label: "Python 3.9" },
  { value: "3.10", label: "Python 3.10" },
  { value: "3.11", label: "Python 3.11" },
  { value: "3.12", label: "Python 3.12" },
  { value: "3.13", label: "Python 3.13" },
];

const NODE_VERSIONS = [
  { value: "auto", label: "autoDetect" },
  { value: "18", label: "Node.js 18 LTS" },
  { value: "20", label: "Node.js 20 LTS" },
  { value: "22", label: "Node.js 22" },
];

export function NewAnalysisScreen({
  isAnalyzing,
  analysisError,
  defaultOptions,
  onAnalyzeRepo,
  onAnalyzeZip,
}) {
  const [sourceTab, setSourceTab] = useState("github");
  const [repoUrl, setRepoUrl] = useState("");
  const [zipFile, setZipFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sandboxApproved, setSandboxApproved] = useState(true);
  const [clientError, setClientError] = useState("");

  const [pythonVersion, setPythonVersion] = useState(
    defaultOptions?.defaultPythonVersion || ""
  );
  const [nodeVersion, setNodeVersion] = useState(
    defaultOptions?.defaultNodeVersion || "20"
  );
  const [timeoutSeconds, setTimeoutSeconds] = useState(
    defaultOptions?.defaultTimeout || 30
  );

  const fileInputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setClientError("");
    const options = { pythonVersion, nodeVersion, timeoutSeconds, sandboxApproved };
    if (sourceTab === "github") {
      const trimmed = repoUrl.trim();
      if (!trimmed) {
        setClientError(t("pleasePasteAPublicGitHubRepository"));
        return;
      }
      if (!/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+/i.test(trimmed)) {
        setClientError(
          t("pleaseEnterAValidPublicGitHub")
        );
        return;
      }
      onAnalyzeRepo(trimmed, options);
    } else {
      if (!zipFile) {
        setClientError(t("pleaseSelectOrDropAZip"));
        return;
      }
      onAnalyzeZip(zipFile, options);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped && dropped.name.toLowerCase().endsWith(".zip")) {
      setClientError("");
      setZipFile(dropped);
    } else if (dropped) {
      setClientError(t("onlyZipArchivesAreSupportedFor"));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 sm:p-7">
        <div className="mb-6">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
            {t("startHereSafeProjectRecovery")}
          </span>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {t("pasteAGitHubRepoOrUpload")}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {t("envixReadsYourProjectSafelyTests")}
          </p>
        </div>

        {clientError && (
          <div className="mb-4 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-xs text-[var(--accent-red)]">
            <AlertMessage message={clientError} />
          </div>
        )}

        {/* Source Tabs: GitHub Repository vs Upload Project (ZIP) */}
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-1">
          <button
            type="button"
            aria-pressed={sourceTab === "github"}
            onClick={() => setSourceTab("github")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              sourceTab === "github"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Github className="h-4 w-4 text-[var(--accent-lime)]" />
            {t("githubRepository")}
          </button>
          <button
            type="button"
            aria-pressed={sourceTab === "zip"}
            onClick={() => setSourceTab("zip")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              sourceTab === "zip"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <FileArchive className="h-4 w-4 text-[var(--accent-lime)]" />
            {t("uploadProjectZIP")}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {sourceTab === "github" ? (
            <div>
              <label
                htmlFor="github-url-input"
                className="mb-2 block text-xs font-medium text-[var(--text-secondary)]"
              >
                {t("publicGitHubRepositoryURL")}
              </label>
              <input
                id="github-url-input"
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                disabled={isAnalyzing}
                required
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
              />
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span>{t("tryAPublicRepo")}</span>
                {[
                  "https://github.com/pallets/flask",
                  "https://github.com/psf/requests",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setRepoUrl(sample)}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime)]"
                  >
                    {sample.replace("https://github.com/", "")}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="zip-upload" className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                {t("projectArchiveZip")}
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                role="button" tabIndex={0}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
                  dragActive
                    ? "border-[var(--accent-lime)] bg-[var(--accent-lime-soft)]"
                    : "border-[var(--border-default)] bg-[var(--bg-inset)] hover:border-[var(--accent-lime-border)]"
                }`}
              >
                <input
                  id="zip-upload"
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
                  <Upload className="h-5 w-5" />
                </div>
                {zipFile ? (
                  <>
                    <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                      {zipFile.name}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {Math.max(1, Math.round(zipFile.size / 1024))} {t("kbClickToReplace")}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {t("dragDropYourProject")} <code className="font-mono">.zip</code> {t("here")}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {t("orClickToBrowseFromYour")}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Advanced Options */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)]">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                {t("advancedOptionsRuntimeTimeout")}
              </span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            {showAdvanced && (
              <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] p-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="adv-python"
                    className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {t("pythonVersion")}
                  </label>
                  <select
                    id="adv-python"
                    value={pythonVersion}
                    onChange={(e) => setPythonVersion(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    {PYTHON_VERSIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.label)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="adv-node"
                    className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {t("nodeVersion")}
                  </label>
                  <select
                    id="adv-node"
                    value={nodeVersion}
                    onChange={(e) => setNodeVersion(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    {NODE_VERSIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.label)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="adv-timeout"
                    className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {t("timeout5120s")}
                  </label>
                  <input
                    id="adv-timeout"
                    type="number"
                    min={5}
                    max={120}
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-3 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={sandboxApproved}
              onChange={(e) => setSandboxApproved(e.target.checked)}
              disabled={isAnalyzing}
              className="h-4 w-4 rounded accent-[var(--accent-lime)]"
            />
            <span>
              {t("iApproveSafelyTestingThisProject")}
            </span>
          </label>

          {analysisError && (
            <div className="rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3.5 text-xs text-[var(--accent-red)]">
              <AlertMessage message={analysisError} />
            </div>
          )}

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={
                isAnalyzing ||
                (sourceTab === "github" ? !repoUrl.trim() : !zipFile)
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("analyzingProject")}
                </>
              ) : (
                <>
                  {t("analyzeProject")}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
