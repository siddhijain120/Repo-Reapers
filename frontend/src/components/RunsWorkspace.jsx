import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { AnalysisProgressScreen } from "./AnalysisProgressScreen";
import { AskEnvixChat } from "./AskEnvixChat";
import { DiagnosisScreen } from "./DiagnosisScreen";
import { RecoveryScreen } from "./RecoveryScreen";
import { ReportsScreen } from "./ReportsScreen";
import { SuggestedFixScreen } from "./SuggestedFixScreen";

const STAGES = [
  {
    id: "progress",
    label: "1. Scan Project",
    hint: "Reading your project files to see what language, packages, and startup command it needs.",
  },
  {
    id: "diagnosis",
    label: "2. Test & Diagnose",
    hint: "Test installing and running your project safely. If anything fails, AI explains why and prepares a fix.",
  },
  {
    id: "fix",
    label: "3. Review Fix",
    hint: "Review the suggested change line by line before applying it—or skip straight to Verification if your project already passed.",
  },
  {
    id: "recovery",
    label: "4. Verify Result",
    hint: "See the real output and confirm whether your project runs cleanly without errors.",
  },
  {
    id: "reports",
    label: "5. Download Reports",
    hint: "Download your Fix Report PDF, Setup & Run Commands PDF, or full setup bundle.",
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
  const alreadyPassed = Boolean(
    recoveryResult?.verified ||
      recoveryResult?.exit_code === 0 ||
      executeResult?.execution_status === "success"
  );

  const isDone = (stageId) => {
    if (stageId === "progress") return Boolean(analysis);
    if (stageId === "diagnosis") {
      return Boolean(diagnosisResult || alreadyPassed);
    }
    if (stageId === "fix") {
      return Boolean(recoveryResult || alreadyPassed);
    }
    if (stageId === "recovery") return alreadyPassed;
    if (stageId === "reports") return alreadyPassed;
    return false;
  };

  const activeStageObj = STAGES.find((s) => s.id === runStage);

  return (
    <div className="space-y-4">
      {/* Clean Stepper Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
        {STAGES.map((stage) => {
          const active = runStage === stage.id;
          const done = isDone(stage.id);
          const spinning =
            (stage.id === "progress" && isAnalyzing) ||
            (stage.id === "diagnosis" &&
              (isPreparing || isExecuting || isDiagnosing)) ||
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
                    active
                      ? "text-[var(--accent-lime-text)]"
                      : "text-[var(--accent-lime)]"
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

      {activeStageObj && (
        <p className="px-1 text-xs text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">
            {activeStageObj.label}:
          </strong>{" "}
          {activeStageObj.hint}
        </p>
      )}

      {runStage === "progress" && (
        <AnalysisProgressScreen
          isAnalyzing={isAnalyzing}
          isPreparing={isPreparing}
          isExecuting={isExecuting}
          isDiagnosing={isDiagnosing}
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
          onGoToVerify={() => onSelectRunStage("recovery")}
          onGoToReports={() => onSelectRunStage("reports")}
        />
      )}

      {runStage === "fix" && (
        <SuggestedFixScreen
          analysis={analysis}
          executeResult={executeResult}
          diagnosisResult={diagnosisResult}
          recoveryAttempts={recoveryAttempts}
          isRecovering={isRecovering}
          recoveryError={recoveryError}
          onApproveAndRetry={onApproveAndRetry}
          onRejectFix={onRejectFix}
          onBackToDiagnosis={() => onSelectRunStage("diagnosis")}
          onGoToVerify={() => onSelectRunStage("recovery")}
          onGoToReports={() => onSelectRunStage("reports")}
        />
      )}

      {runStage === "recovery" && (
        <RecoveryScreen
          analysis={analysis}
          prepareResult={prepareResult}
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

      <AskEnvixChat
        analysis={analysis}
        prepareResult={prepareResult}
        executeResult={executeResult}
        diagnosisResult={diagnosisResult}
        recoveryAttempts={recoveryAttempts}
      />
    </div>
  );
}
