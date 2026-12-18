import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { AnalysisProgressScreen } from "./AnalysisProgressScreen";
import { DiagnosisScreen } from "./DiagnosisScreen";
import { RecoveryScreen } from "./RecoveryScreen";
import { ReportsScreen } from "./ReportsScreen";
import { SuggestedFixScreen } from "./SuggestedFixScreen";

const STAGES = [
  {
    id: "progress",
    label: "1. Progress",
    hint: "Cloning or extracting your project and reading its config files safely (no code is run yet).",
  },
  {
    id: "diagnosis",
    label: "2. Diagnosis & Sandbox",
    hint: "Approve Docker package install and project execution, then ask Groq AI to explain any errors.",
  },
  {
    id: "fix",
    label: "3. Suggested Fix",
    hint: "Review the exact line-by-line code change (green = added, red = removed) before approving a retry.",
  },
  {
    id: "recovery",
    label: "4. Recovery & Verify",
    hint: "See whether the approved fix passed inside Docker (Exit Code 0 = Success, Exit Code 1 = Failed).",
  },
  {
    id: "reports",
    label: "5. Reports",
    hint: "Download your Fix Report PDF, Setup & Run Commands PDF, Companion ZIP, or JSON report.",
  },
];

export function RunsWorkspace({
  runStage,
  onSelectRunStage,
  sourceType,
  isAnalyzing,
  analysis,
  analysisError,
  onBackToNewAnalysis,
  prepareResult,
  isPreparing,
  prepareError,
  onPrepare,
  executeResult,
  isExecuting,
  executeError,
  onExecute,
  diagnosisResult,
  isDiagnosing,
  diagnosisError,
  onDiagnose,
  recoveryAttempts,
  recoveryResult,
  isRecovering,
  recoveryError,
  onApproveAndRetry,
  onRejectFix,
  defaultOptions,
}) {
  const isDone = (stageId) => {
    if (stageId === "progress") return Boolean(analysis);
    if (stageId === "diagnosis") return Boolean(diagnosisResult);
    if (stageId === "fix") return Boolean(recoveryResult);
    if (stageId === "recovery") return Boolean(recoveryResult?.verified);
    if (stageId === "reports") return Boolean(analysis);
    return false;
  };

  return (
    <div className="space-y-5">
      {/* Clean Sub-stage Pill Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
        {STAGES.map((stage) => {
          const active = runStage === stage.id;
          const done = isDone(stage.id);
          const spinning =
            (stage.id === "progress" && isAnalyzing) ||
            (stage.id === "recovery" && isRecovering);

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectRunStage(stage.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[var(--accent-lime)] text-[var(--accent-lime-text)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {spinning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : done ? (
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    active ? "text-[var(--accent-lime-text)]" : "text-[var(--accent-lime)]"
                  }`}
                />
              ) : (
                <Circle className="h-3.5 w-3.5 opacity-60" />
              )}
              <span>{stage.label}</span>
            </button>
          );
        })}
      </div>

      {/* Plain-English Stage Guide */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">
          {STAGES.find((s) => s.id === runStage)?.label}:
        </strong>{" "}
        {STAGES.find((s) => s.id === runStage)?.hint}
      </div>

      {runStage === "progress" && (
        <AnalysisProgressScreen
          isAnalyzing={isAnalyzing}
          analysis={analysis}
          analysisError={analysisError}
          sourceType={sourceType}
          onContinueToDiagnosis={() => onSelectRunStage("diagnosis")}
          onRetry={onBackToNewAnalysis}
        />
      )}

      {runStage === "diagnosis" && (
        <DiagnosisScreen
          analysis={analysis}
          prepareResult={prepareResult}
          isPreparing={isPreparing}
          prepareError={prepareError}
          onPrepare={onPrepare}
          executeResult={executeResult}
          isExecuting={isExecuting}
          executeError={executeError}
          onExecute={onExecute}
          diagnosisResult={diagnosisResult}
          isDiagnosing={isDiagnosing}
          diagnosisError={diagnosisError}
          onDiagnose={onDiagnose}
          defaultOptions={defaultOptions}
          onGoToSuggestedFix={() => onSelectRunStage("fix")}
          onGoToReports={() => onSelectRunStage("reports")}
        />
      )}

      {runStage === "fix" && (
        <SuggestedFixScreen
          analysis={analysis}
          diagnosisResult={diagnosisResult}
          recoveryAttempts={recoveryAttempts}
          isRecovering={isRecovering}
          recoveryError={recoveryError}
          onApproveAndRetry={onApproveAndRetry}
          onRejectFix={onRejectFix}
        />
      )}

      {runStage === "recovery" && (
        <RecoveryScreen
          analysis={analysis}
          recoveryResult={recoveryResult}
          isRecovering={isRecovering}
          recoveryAttempts={recoveryAttempts}
          executeResult={executeResult}
          onViewReports={() => onSelectRunStage("reports")}
          onBackToDiagnosis={() => onSelectRunStage("diagnosis")}
        />
      )}

      {runStage === "reports" && (
        <ReportsScreen
          analysis={analysis}
          prepareResult={prepareResult}
          executeResult={executeResult}
          diagnosisResult={diagnosisResult}
          recoveryResult={recoveryResult}
          recoveryAttempts={recoveryAttempts}
        />
      )}
    </div>
  );
}
