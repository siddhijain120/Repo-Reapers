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
            Workspace Overview
          </span>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            Ready to recover a broken repository?
          </h2>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
            Paste a public GitHub URL or upload a project ZIP. Envix clones it
            into a safe sandbox, inspects dependencies, diagnoses errors with
            Groq AI, and verifies approved fixes in Docker.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)]"
          >
            <Plus className="h-4 w-4" />
            New Analysis
          </button>
          {analysis && (
            <button
              type="button"
              onClick={onOpenCurrentRun}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Resume Active Run
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live System & Backend Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>FastAPI Backend</span>
            <Server className="h-4 w-4 text-[var(--accent-lime)]" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {connected ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-lime)]" />
            ) : (
              <XCircle className="h-4 w-4 text-[var(--accent-red)]" />
            )}
            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {connected ? "Connected" : "Offline"}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {connected
              ? `Groq AI: ${healthState.data?.groq_configured ? "Configured" : "Key Missing"}`
              : healthState.error || "Start backend on port 8000"}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Docker Engine</span>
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
                : "Unavailable"}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {sys?.docker_cli?.installed
              ? sys.docker_cli.version
              : "Docker CLI not found"}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Host Runtime</span>
            <Cpu className="h-4 w-4 text-[var(--accent-amber)]" />
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
            Python {sys?.python?.version || "—"}
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
            {sys?.os ? `${sys.os.system} • ${sys.cpu?.count || "?"} cores` : "Inspecting host..."}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Recorded Runs</span>
            <Activity className="h-4 w-4 text-[var(--accent-lime)]" />
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
            {historyCount} completed
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="mt-1 font-mono text-[11px] font-medium text-[var(--accent-lime)] hover:underline"
          >
            View Run History →
          </button>
        </div>
      </div>

      {/* Active Run Summary Card */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Current Active Run
          </h3>
          {analysis ? (
            <StatusBadge
              status={recoveryResult?.verified ? "verified" : "detected"}
              label={recoveryResult?.verified ? "verified" : analysis.clone_status}
            />
          ) : (
            <StatusBadge status="pending" label="no active run" />
          )}
        </div>

        {analysis ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                {analysis.repo_name}
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                Run ID: {analysis.run_id} • {analysis.dependencies?.length || 0} dependencies •{" "}
                {analysis.python_files_count || 0} Python files
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCurrentRun}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-lime)] px-4 py-2 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              Open Run Workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            No repository analyzed in this session yet. Click{" "}
            <strong className="text-[var(--text-primary)]">+ New Analysis</strong> in the
            sidebar to inspect a repository.
          </p>
        )}
      </div>
    </div>
  );
}
