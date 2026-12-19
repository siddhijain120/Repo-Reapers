import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

const BASE_STEPS = [
  { key: "clone", label: "Cloning repository" },
  { key: "fingerprint", label: "Fingerprinting environment" },
  { key: "deps", label: "Analyzing dependencies" },
  { key: "issues", label: "Detecting issues" },
];

export function AnalysisProgressScreen({
  isAnalyzing,
  isPreparing,
  isExecuting,
  isDiagnosing,
  analysis,
  analysisError,
  sourceType,
  onContinueToDiagnosis,
  onRetry,
}) {
  const [simulatedStage, setSimulatedStage] = useState(0);
  const isPipelineBusy = Boolean(
    isAnalyzing || isPreparing || isExecuting || isDiagnosing
  );

  useEffect(() => {
    if (!isAnalyzing) {
      if (analysis) setSimulatedStage(4);
      return undefined;
    }
    setSimulatedStage(0);
    const timers = [
      setTimeout(() => setSimulatedStage(1), 650),
      setTimeout(() => setSimulatedStage(2), 1400),
      setTimeout(() => setSimulatedStage(3), 2200),
    ];
    return () => timers.forEach(clearTimeout);
  }, [isAnalyzing, analysis]);

  const progressPercent = isPreparing
    ? 60
    : isExecuting
      ? 78
      : isDiagnosing
        ? 92
        : analysis
          ? 100
          : analysisError
            ? Math.max(25, simulatedStage * 25)
            : Math.min(48, (simulatedStage + 1) * 12);

  const overallStatus = analysisError
    ? "failed"
    : isPipelineBusy
      ? "running"
      : analysis
        ? "verified"
        : "pending";

  const steps = BASE_STEPS.map((s, idx) => {
    const label =
      idx === 0 && sourceType === "zip" ? "Extracting project ZIP" : s.label;

    if (analysis) {
      return { ...s, label, status: "verified" };
    }
    if (analysisError) {
      if (idx < simulatedStage) return { ...s, label, status: "verified" };
      if (idx === simulatedStage) return { ...s, label, status: "failed" };
      return { ...s, label, status: "pending" };
    }
    if (isAnalyzing) {
      if (idx < simulatedStage) return { ...s, label, status: "verified" };
      if (idx === simulatedStage) return { ...s, label, status: "running" };
      return { ...s, label, status: "pending" };
    }
    return { ...s, label, status: "pending" };
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              Analysis Progress
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              {isPreparing
                ? `Testing packages for ${analysis?.repo_name || "project"}...`
                : isExecuting
                  ? `Running ${analysis?.repo_name || "project"} in sandbox...`
                  : isDiagnosing
                    ? "Preparing plain-English AI fix & report..."
                    : analysis
                      ? `Completed inspection for ${analysis.repo_name}`
                      : analysisError
                        ? "Repository inspection failed"
                        : "Inspecting project in isolated workspace"}
            </h2>
          </div>
          <StatusBadge status={overallStatus} />
        </div>

        {/* Animated Progress Bar */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
            <span>
              {analysis
                ? "Static analysis complete"
                : analysisError
                  ? "Stopped on error"
                  : "Running static safety checks..."}
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-inset)]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                analysisError ? "bg-[var(--accent-red)]" : "bg-[var(--accent-lime)]"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {analysisError && (
          <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-4 text-xs text-[var(--accent-red)]">
            <p className="font-semibold">What went wrong:</p>
            <p className="font-mono break-words">{analysisError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-[var(--accent-red-border)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Try Another Link or ZIP
            </button>
          </div>
        )}

        {/* Step Checklist */}
        <ul className="mt-6 space-y-3">
          {steps.map((step) => (
            <li
              key={step.key}
              className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-3 text-xs"
            >
              <div className="flex items-center gap-3">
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
                <span className="font-medium text-[var(--text-primary)]">
                  {step.label}
                </span>
              </div>
              <StatusBadge status={step.status} />
            </li>
          ))}
        </ul>

        {analysis && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Run ID: {analysis.run_id}
            </span>
            <button
              type="button"
              onClick={onContinueToDiagnosis}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              View Diagnosis &amp; Insights
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
