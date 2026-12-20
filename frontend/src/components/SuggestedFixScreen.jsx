import { t } from "../i18n";
import { AlertMessage, ReadAloud } from "./ReadAloud";
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  FileCode2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { computeLineDiff } from "../utils/diff";
import { StatusBadge } from "./StatusBadge";

export function SuggestedFixScreen({
  analysis,
  executeResult,
  diagnosisResult,
  recoveryAttempts,
  isRecovering,
  recoveryError,
  onApproveAndRetry,
  onRejectFix,
  onBackToDiagnosis,
  onGoToVerify,
  onGoToReports,
}) {
  const proposedFiles = diagnosisResult?.proposed_files || [];
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [explicitApprove, setExplicitApprove] = useState(true);
  const [rejectedNotice, setRejectedNotice] = useState(false);

  const activeFile = proposedFiles[selectedFileIdx] || null;
  const originalContent = useMemo(() => {
    if (!activeFile) return "";
    if (activeFile.original_content !== undefined) {
      return activeFile.original_content;
    }
    return analysis?.original_files?.[activeFile.filename] || "";
  }, [activeFile, analysis]);

  const diff = useMemo(() => {
    if (!activeFile) return { lines: [], added: 0, removed: 0 };
    return computeLineDiff(originalContent, activeFile.proposed_content || "");
  }, [activeFile, originalContent]);

  const attemptsUsed = recoveryAttempts?.length || 0;
  const maxAttempts = 3;
  const nextAttempt = Math.min(maxAttempts, attemptsUsed + 1);
  const attemptsExhausted = attemptsUsed >= maxAttempts;

  if (!diagnosisResult || proposedFiles.length === 0) {
    const alreadyPassed = executeResult?.execution_status === "success";
    return (
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center text-xs space-y-4">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          {alreadyPassed
            ? t("noFixesNeededYourProjectAlready")
            : t("noCodeFixHasBeenGenerated")}
        </p>
        <p className="mx-auto max-w-md text-[var(--text-muted)]">
          {alreadyPassed
            ? t("yourProjectInstalledAndRanCleanly")
            : t("goToStep2TestDiagnose")}
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          {alreadyPassed ? (
            <>
              <button
                type="button"
                onClick={onGoToVerify}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                {t("viewVerificationResult")}
              </button>
              <button
                type="button"
                onClick={onGoToReports}
                className="rounded-xl bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
              >
                {t("downloadReports")}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onBackToDiagnosis}
              className="rounded-xl bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              {t("backToStep2TestDiagnose")}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & File Tabs */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
              <FileCode2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono text-base font-bold text-[var(--text-primary)]">
                  {activeFile.filename}
                </h2>
                <span className="rounded-md border border-[var(--accent-lime-border)] bg-[var(--diff-add-bg)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--diff-add-text)]">
                  +{diff.added}
                </span>
                <span className="rounded-md border border-[var(--accent-red-border)] bg-[var(--diff-del-bg)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--diff-del-text)]">
                  -{diff.removed}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {t("reviewTheProposedChangeBelowBefore")}
              </p>
            </div>
          </div>

          <StatusBadge
            status={attemptsExhausted ? "failed" : "inferred"}
            label={t("attempt447", attemptsUsed, maxAttempts)}
          />
        </div>

        {proposedFiles.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {proposedFiles.map((file, idx) => (
              <button
                key={`${file.filename}-${idx}`}
                type="button"
                onClick={() => setSelectedFileIdx(idx)}
                className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                  idx === selectedFileIdx
                    ? "border-[var(--accent-lime)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]"
                    : "border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {file.filename}
              </button>
            ))}
          </div>
        )}

        {/* Real Green/Red Code Diff Viewer */}
        <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)]">
          <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] px-3.5 py-2 font-mono text-[11px] text-[var(--text-muted)]">
            <span>{t("unifiedDiff")} {activeFile.filename}</span>
            <span>
              {diff.lines.length} {t("lineS")}
            </span>
          </div>
          <div className="max-h-80 overflow-auto font-mono text-xs leading-relaxed">
            {diff.lines.map((line, i) => {
              const rowBg =
                line.type === "add"
                  ? "bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]"
                  : line.type === "del"
                    ? "bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]"
                    : "text-[var(--text-secondary)]";
              const prefix =
                line.type === "add" ? "+" : line.type === "del" ? "-" : " ";

              return (
                <div
                  key={i}
                  className={`grid grid-cols-[30px_30px_14px_minmax(0,1fr)] sm:grid-cols-[44px_44px_20px_minmax(0,1fr)] items-start px-2 py-0.5 ${rowBg}`}
                >
                  <span className="select-none pr-2 text-right text-[11px] text-[var(--text-secondary)]">
                    {line.oldLine ?? ""}
                  </span>
                  <span className="select-none pr-2 text-right text-[11px] text-[var(--text-secondary)]">
                    {line.newLine ?? ""}
                  </span>
                  <span className="select-none font-bold">{prefix}</span>
                  <span className="whitespace-pre-wrap break-all">
                    {line.text || " "}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Plain-English "Why this fix?" Explanation */}
        <div className="mt-5 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--accent-lime)]">
            <ShieldCheck className="h-4 w-4" />
            {t("whyThisFix")}
          </div>
          <p className="mt-1.5 leading-relaxed text-[var(--text-primary)]">
            {diagnosisResult.why_fix_works ||
              activeFile.explanation ||
              diagnosisResult.suggested_fix}
          </p>
          <ReadAloud auto text={[t("whyThisFix"), diagnosisResult.why_fix_works || activeFile.explanation, diagnosisResult.suggested_fix].filter(Boolean).join(". ")} />
          {diagnosisResult.suggested_fix && (
            <p className="mt-1.5 text-[var(--text-secondary)]">
              <strong>{t("summary")}</strong> {diagnosisResult.suggested_fix}
            </p>
          )}
        </div>

        {/* Explicit Approval & Action Buttons */}
        <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={explicitApprove}
              onChange={(e) => setExplicitApprove(e.target.checked)}
              disabled={isRecovering || attemptsExhausted}
              className="h-4 w-4 rounded accent-[var(--accent-lime)]"
            />
            <span>
              {t("iHaveReviewedTheDiffAbove")}
            </span>
          </label>

          {recoveryError && (
            <div className="rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-xs text-[var(--accent-red)]">
              <AlertMessage message={recoveryError} />
            </div>
          )}

          {rejectedNotice && (
            <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber)]">
              <span role="status">{t("fixRejectedNoChangesWereApplied")}</span>
              <ReadAloud auto text={t("fixRejectedNoChangesWereApplied")} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!explicitApprove || isRecovering || attemptsExhausted}
              onClick={() => {
                setRejectedNotice(false);
                onApproveAndRetry(proposedFiles);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRecovering ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("applyingFixPreparingReport")}
                </>
              ) : attemptsExhausted ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {t("maxRetriesReached33")}
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  {t("approveFixGenerateReport")}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isRecovering}
              onClick={() => {
                setRejectedNotice(true);
                onRejectFix?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-red)] transition hover:opacity-90"
            >
              <XCircle className="h-4 w-4" />
              {t("reject")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
