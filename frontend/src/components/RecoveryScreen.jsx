import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Loader2,
  Terminal,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export function RecoveryScreen({
  analysis,
  prepareResult,
  recoveryResult,
  isRecovering,
  recoveryAttempts,
  executeResult,
  onViewReports,
  onBackToDiagnosis,
}) {
  const [copied, setCopied] = useState(false);

  const activeResult = recoveryResult || executeResult;
  const isVerified = Boolean(
    recoveryResult?.verified ||
      recoveryResult?.execution_status === "verified" ||
      recoveryResult?.exit_code === 0 ||
      executeResult?.execution_status === "success"
  );

  const steps = [
    {
      label: "Applying code changes",
      status: isRecovering
        ? "running"
        : recoveryResult
          ? "verified"
          : executeResult
            ? "verified"
            : "pending",
    },
    {
      label: "Installing dependencies",
      status: isRecovering
        ? "running"
        : recoveryResult
          ? recoveryResult.install_status === "failed"
            ? "failed"
            : "verified"
          : prepareResult
            ? prepareResult.dependency_installation_status === "failed"
              ? "failed"
              : "verified"
            : "pending",
    },
    {
      label: "Running the project",
      status: isRecovering
        ? "pending"
        : activeResult
          ? activeResult.exit_code === 0
            ? "verified"
            : "failed"
          : "pending",
    },
    {
      label: "Verifying the project",
      status: isRecovering
        ? "pending"
        : isVerified
          ? "verified"
          : activeResult
            ? "failed"
            : "pending",
    },
  ];

  const stdoutText = activeResult?.stdout || "(empty)";
  const stderrText = activeResult?.stderr || "(empty)";
  const installSucceeded = Boolean(
    recoveryResult?.install_status === "success" ||
      (!recoveryResult && prepareResult?.dependency_installation_status === "success")
  );
  const missingEnvMatch = stderrText.match(/KeyError:\s*['"]([A-Z0-9_]+)['"]/);
  const missingEnvName = missingEnvMatch?.[1] || null;

  const handleCopyLogs = async () => {
    const combined = `--- STDOUT ---\n${stdoutText}\n\n--- STDERR ---\n${stderrText}`;
    try {
      await navigator.clipboard.writeText(combined);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      {recoveryResult?.isFallback && (
        <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3.5 text-xs text-[var(--accent-amber)]">
          <strong>Preview Notice:</strong> {recoveryResult.fallbackReason}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              Recovery &amp; Verification
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              {isRecovering
                ? "Testing your approved fix..."
                : isVerified
                  ? "Verified Working! Your project runs cleanly"
                  : installSucceeded && activeResult
                    ? "Packages Installed — Local Config Needed to Start"
                    : activeResult
                      ? "Needs Another Look"
                      : "Awaiting approved fix or execution"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {recoveryAttempts?.length > 0 && (
              <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
                Attempt {recoveryAttempts.length}/3
              </span>
            )}
            <StatusBadge
              status={
                isRecovering
                  ? "running"
                  : isVerified
                    ? "verified"
                    : activeResult
                      ? "failed"
                      : "pending"
              }
            />
          </div>
        </div>

        {/* 4-Step Recovery Checklist */}
        <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {steps.map((step) => (
            <li
              key={step.label}
              className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-3 text-xs"
            >
              <span className="flex items-center gap-2.5 font-medium text-[var(--text-primary)]">
                {step.status === "verified" && (
                  <CheckCircle2 className="h-4 w-4 text-[var(--accent-lime)]" />
                )}
                {step.status === "running" && (
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-amber)]" />
                )}
                {step.status === "failed" && (
                  <XCircle className="h-4 w-4 text-[var(--accent-red)]" />
                )}
                {step.status === "pending" && (
                  <Circle className="h-4 w-4 text-[var(--text-muted)]" />
                )}
                {step.label}
              </span>
              <StatusBadge status={step.status} />
            </li>
          ))}
        </ul>

        {/* Plain-English Outcome Summary for Beginners */}
        {!isRecovering && activeResult && !isVerified && (
          <div className="mt-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs leading-relaxed text-[var(--text-primary)]">
            {installSucceeded ? (
              <>
                <p className="font-bold">
                  Good news: all required packages installed cleanly!
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  {missingEnvName ? (
                    <>
                      The app only stopped when starting because it expects an
                      environment variable (
                      <code className="font-mono font-semibold text-[var(--text-primary)]">
                        {missingEnvName}
                      </code>
                      ) that isn&apos;t set inside the empty sandbox. You don&apos;t
                      need to keep retrying — click{" "}
                      <strong>View &amp; Download Report</strong> below for your
                      complete setup guide.
                    </>
                  ) : (
                    <>
                      The app stopped during startup (usually because it needs
                      local environment variables or an external service like a
                      database). Click{" "}
                      <strong>View &amp; Download Report</strong> below for the
                      complete fix &amp; setup instructions.
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">Package installation hit an error</p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Open the technical output below or use{" "}
                  <strong>Ask Envix AI</strong> in the bottom-right corner to
                  understand what happened, then download your report.
                </p>
              </>
            )}
          </div>
        )}

        {/* Collapsible Technical Output (stdout / stderr / Exit Code) */}
        <details
          open={isVerified}
          className="mt-5 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)]"
        >
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 bg-[var(--bg-sidebar)] px-4 py-2.5 text-xs select-none">
            <div className="flex items-center gap-2 font-mono text-[var(--text-primary)]">
              <Terminal className="h-4 w-4 text-[var(--accent-lime)]" />
              <span>Technical Output • $ {activeResult?.command || "python app.py"}</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span className="text-[var(--text-muted)]">
                Exit Code:{" "}
                <strong
                  className={
                    activeResult?.exit_code === 0
                      ? "text-[var(--accent-lime)]"
                      : "text-[var(--accent-red)]"
                  }
                >
                  {activeResult?.exit_code === 0
                    ? "0 (Success)"
                    : activeResult?.exit_code !== undefined && activeResult?.exit_code !== null
                      ? `${activeResult.exit_code} (Error)`
                      : "—"}
                </strong>
              </span>
              <span className="text-[var(--text-muted)]">
                Duration: {activeResult?.duration_seconds ?? "—"}s
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleCopyLogs();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-lime)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </summary>

          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-default)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="p-4">
              <div className="mb-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--accent-lime)]">
                stdout
              </div>
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                {stdoutText}
              </pre>
            </div>
            <div className="p-4">
              <div className="mb-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--accent-red)]">
                stderr
              </div>
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
                {stderrText}
              </pre>
            </div>
          </div>
        </details>

        {/* Footer CTA */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-wrap items-center gap-3">
            {onBackToDiagnosis && (
              <button
                type="button"
                onClick={onBackToDiagnosis}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                Back to Diagnosis
              </button>
            )}
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {analysis?.repo_name ? `Repository: ${analysis.repo_name}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={onViewReports}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
          >
            View &amp; Download Report
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
