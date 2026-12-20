import { t } from "../i18n";
import { ReadAloud } from "./ReadAloud";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  HardDrive,
  Plus,
  Server,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export function OverviewScreen({
  healthState,
  systemInfoState,
  analysis,
  recoveryResult,
  historyCount,
  onStartNewAnalysis,
  onOpenCurrentRun,
  onOpenHistory,
}) {
  const sys = systemInfoState.data;
  const connected = healthState.status === "connected";

  return (
    <div className="space-y-6">
      {/* Welcome / Quick Start Banner */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 sm:flex-row sm:items-center">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
            {t("workspaceOverview")}
          </span>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {t("readyToRecoverABrokenRepository")}
          </h2>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
            {t("pasteAPublicGitHubURLOr")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)]"
          >
            <Plus className="h-4 w-4" />
            {t("newAnalysis")}
          </button>
          {analysis && (
            <button
              type="button"
              onClick={onOpenCurrentRun}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {t("resumeActiveRun")}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live System & Backend Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t("fastapiBackend")}</span>
            <Server className="h-4 w-4 text-[var(--accent-lime)]" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {connected ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-lime)]" />
            ) : (
              <XCircle className="h-4 w-4 text-[var(--accent-red)]" />
            )}
            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {connected ? t("connected") : t("offline")}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {connected
              ? `Groq AI: ${healthState.data?.groq_configured ? t("configured") : t("keyMissing")}`
              : t("startBackendOnPort8000")}
          </p>
          <ReadAloud text={t("fastapiBackend") + ". " + (connected ? t("connected") : t("offline"))} />
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t("dockerEngine")}</span>
            <HardDrive className="h-4 w-4 text-[var(--accent-info)]" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {sys?.docker_engine?.connected ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-lime)]" />
            ) : (
              <XCircle className="h-4 w-4 text-[var(--accent-red)]" />
            )}
            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {sys?.docker_engine?.connected
                ? `v${sys.docker_engine.server_version}`
                : t("unavailable")}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {sys?.docker_cli?.installed
              ? sys.docker_cli.version
              : t("dockerCLINotFound")}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t("hostRuntime")}</span>
            <Cpu className="h-4 w-4 text-[var(--accent-amber)]" />
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
            Python {sys?.python?.version || "—"}
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {sys?.os ? t("cores", sys.os.system, sys.cpu?.count || "?") : t("inspectingHost")}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t("recordedRuns")}</span>
            <Activity className="h-4 w-4 text-[var(--accent-lime)]" />
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
            {historyCount} {t("completed")}
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="mt-1 font-mono text-[11px] font-medium text-[var(--accent-lime)] hover:underline"
          >
            {t("viewRunHistory")}
          </button>
        </div>
      </div>

      {/* Active Run Summary Card */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {t("currentActiveRun")}
          </h3>
          {analysis ? (
            <StatusBadge
              status={recoveryResult?.verified ? "verified" : "detected"}
              label={recoveryResult?.verified ? "verified" : analysis.clone_status}
            />
          ) : (
            <StatusBadge status="pending" label={t("noActiveRun")} />
          )}
        </div>

        {analysis ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                {analysis.repo_name}
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                {t("runID")} {analysis.run_id} • {analysis.dependencies?.length || 0} {t("dependencies")}{" "}
                {analysis.python_files_count || 0} {t("pythonFiles")}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCurrentRun}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-lime)] px-4 py-2 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              {t("openRunWorkspace")}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            {t("noRepositoryAnalyzedInThisSession")}{" "}
            <strong className="text-[var(--text-primary)]">{t("newAnalysisLink")}</strong> {t("inTheSidebarToInspectA")}
          </p>
        )}
      </div>
    </div>
  );
}
