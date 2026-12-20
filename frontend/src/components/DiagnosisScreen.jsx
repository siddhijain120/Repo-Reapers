import { t } from "../i18n";
import { AlertMessage, ReadAloud } from "./ReadAloud";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";

function formatExitLabel(exitCode, timedOut = false) {
  if (timedOut || exitCode === null || exitCode === undefined) {
    return t("timedOut");
  }
  return exitCode === 0 ? t("passed") : t("errorFound");
}

function inferFramework(analysis) {
  if (analysis?.framework?.name) {
    return {
      name: analysis.framework.name,
      status: analysis.framework.status || "inferred",
    };
  }
  if (analysis.frameworks?.length) return { name: analysis.frameworks.join(", "), status: "detected" };
  const deps = (analysis?.dependencies || []).map((d) =>
    String(d.name || "").toLowerCase()
  );
  if (deps.includes("fastapi")) return { name: "FastAPI", status: "inferred" };
  if (deps.includes("flask")) return { name: "Flask", status: "inferred" };
  if (deps.includes("django")) return { name: "Django", status: "inferred" };
  if (deps.includes("streamlit")) return { name: "Streamlit", status: "inferred" };
  if (deps.includes("pytest")) return { name: "Pytest / CLI", status: "inferred" };
  if (deps.includes("react")) return { name: "React", status: "inferred" };
  return { name: t("standardProject"), status: "unknown" };
}

export function DiagnosisScreen({
  analysis,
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
  defaultOptions,
  onGoToSuggestedFix,
  onGoToVerify,
  onGoToReports,
}) {
  const [prepareApproved, setPrepareApproved] = useState(false);
  const [execApproved, setExecApproved] = useState(false);
  const [execCommand, setExecCommand] = useState(
    analysis?.candidate_entry_points?.[0]?.command || "python app.py"
  );

  useEffect(() => {
    setExecCommand(
      analysis?.candidate_entry_points?.[0]?.command || "python app.py"
    );
    setPrepareApproved(false);
    setExecApproved(false);
  }, [analysis]);

  if (!analysis) {
    return (
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center text-xs text-[var(--text-muted)]">
        {t("submitAGitHubLinkOrZIP")}
      </div>
    );
  }

  const pyValue =
    analysis.python_version?.declared ||
    analysis.python_version?.inferred ||
    t("311Default");
  const framework = inferFramework(analysis);

  const installFailed = prepareResult?.dependency_installation_status === "failed";
  const execFailed = Boolean(executeResult && executeResult.execution_status !== "success");
  const execPassed = Boolean(executeResult && executeResult.execution_status === "success");
  const hasAnyError = installFailed || execFailed;

  const description = t("projectSummary", analysis.repo_name,
    analysis.languages?.join(", ") || framework.name, analysis.dependencies?.length || 0);
  const summary = [
    description,
    installFailed ? t("packageInstallationFailedReviewTheAI") :
      execFailed ? t("theProjectHitARuntimeError") : execPassed ? t("everythingInstalledAndRanCleanly") :
      t("approveStep1BelowToTest")
  ].filter(Boolean).join(". ");

  const sysDeps = (analysis.system_dependencies || []).filter(
    (d) => (typeof d === "string" ? d : d.name) !== "Not statically declared"
  );
  const envVars = (analysis.env_vars || []).filter(
    (v) => (typeof v === "string" ? v : v.name) !== "None detected in config"
  );
  const extServices = (analysis.external_services || []).filter(
    (s) => (typeof s === "string" ? s : s.name) !== "None detected"
  );
  const ports = (analysis.ports || []).filter(
    (p) => (typeof p !== "object" ? p : String(p.port || p.name || "")) !== "Not detected"
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Column: Clean 3-Step Guided Testing */}
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t("testDiagnose")} {analysis.repo_name}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {description}{" "}
                {installFailed
                  ? t("packageInstallationFailedReviewTheAI")
                  : execFailed
                    ? t("theProjectHitARuntimeError")
                    : execPassed
                      ? t("everythingInstalledAndRanCleanly")
                      : t("approveStep1BelowToTest")}
              </p>
            </div>
            {execPassed ? (
              <StatusBadge status="verified" label={t("working")} />
            ) : hasAnyError ? (
              <StatusBadge status="failed" label={t("needsFix")} />
            ) : (
              <StatusBadge status="detected" label={t("readyToTest")} />
            )}
          </div>

          {/* Step 1: Install Packages */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  {t("step1InstallRequiredPackages")}
                </span>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {t("createsAnIsolatedTestEnvironmentAnd")}
                </p>
              </div>
              {prepareResult && (
                <StatusBadge
                  status={installFailed ? "failed" : "verified"}
                  label={installFailed ? t("installFailed") : t("installed")}
                />
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={prepareApproved}
                onChange={(e) => setPrepareApproved(e.target.checked)}
                disabled={isPreparing}
                className="h-4 w-4 rounded accent-[var(--accent-lime)]"
              />
              <span>{t("iApproveInstallingThesePackagesInside")}</span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!prepareApproved || isPreparing}
                onClick={() =>
                  onPrepare(
                    analysis.run_id,
                    prepareApproved,
                    defaultOptions?.defaultPythonVersion || ""
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
              >
                {isPreparing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("installingPackages")}
                  </>
                ) : (
                  t("installPackages")
                )}
              </button>

              {installFailed && (
                <button
                  type="button"
                  disabled={isDiagnosing}
                  onClick={() => onDiagnose(analysis.run_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
                >
                  {isDiagnosing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {t("analyzingError")}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      {t("explainErrorSuggestFix")}
                    </>
                  )}
                </button>
              )}
            </div>
            {prepareError && (
              <p className="text-[var(--accent-red)]"><AlertMessage message={prepareError} /></p>
            )}
          </div>

          {/* Step 2: Run Project (only shown as interactive once Step 1 passes) */}
          {installFailed ? (
            <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {t("step2RunTheProjectWaiting")}
              </span>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {t("becausePackageInstallationFailedInStep")}{" "}
                <code className="font-mono text-[var(--text-primary)]">{execCommand}</code>{" "}
                {t("yetClick")} <strong className="text-[var(--text-primary)]">{t("explainErrorSuggestFix")}</strong> {t("aboveOr")}{" "}
                <strong className="text-[var(--text-primary)]">{t("step3ReviewSuggestedFix")}</strong> {t("belowToFixItFirst")}
              </p>
            </div>
          ) : !prepareResult ? (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {t("step2RunTheProject")}
              </span>
              <p className="mt-1 text-[11px]">
                {t("completeStep1InstallRequiredPackages")}{" "}
                <code className="font-mono text-[var(--text-secondary)]">{execCommand}</code>.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t("step2RunTheProject")}
                  </span>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {t("confirmOrEditTheStartupCommand")}
                  </p>
                </div>
                {executeResult && (
                  <StatusBadge
                    status={execPassed ? "verified" : "failed"}
                    label={formatExitLabel(
                      executeResult.exit_code,
                      executeResult.timed_out
                    )}
                  />
                )}
              </div>

              <input
                type="text"
                aria-label={t("startupCommand")}
                value={execCommand}
                onChange={(e) => setExecCommand(e.target.value)}
                disabled={isExecuting}
                placeholder="python app.py"
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
              />

              <label className="flex cursor-pointer items-center gap-2 text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={execApproved}
                  onChange={(e) => setExecApproved(e.target.checked)}
                  disabled={isExecuting}
                  className="h-4 w-4 rounded accent-[var(--accent-lime)]"
                />
                <span>{t("iApproveRunningThisCommandIn")}</span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!execApproved || !execCommand.trim() || isExecuting}
                  onClick={() =>
                    onExecute(
                      analysis.run_id,
                      execCommand,
                      execApproved,
                      defaultOptions?.defaultTimeout || 30
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  {isExecuting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {t("running")}
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                      {t("runProject")}
                    </>
                  )}
                </button>

                {(hasAnyError || prepareResult || executeResult) && (
                  <button
                    type="button"
                    disabled={isDiagnosing}
                    onClick={() => onDiagnose(analysis.run_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
                  >
                    {isDiagnosing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {t("analyzingError")}
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        {hasAnyError ? t("explainErrorSuggestFix") : t("checkWithAI")}
                      </>
                    )}
                  </button>
                )}
              </div>
              {executeError && (
                <p className="text-[var(--accent-red)]"><AlertMessage message={executeError} /></p>
              )}
              {diagnosisError && (
                <p className="text-[var(--accent-red)]"><AlertMessage message={diagnosisError} /></p>
              )}
            </div>
          )}

          {/* Outcome Banner & Logs */}
          {execPassed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-4 text-xs">
              <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-lime)]" />
                <div>
                  <p className="font-bold">{t("everythingPassed")}</p>
                  <p className="text-[var(--text-secondary)]">
                    {t("noFixesAreNeededViewThe")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGoToVerify}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  {t("viewOutput")}
                </button>
                <button
                  type="button"
                  onClick={onGoToReports}
                  className="rounded-lg bg-[var(--accent-lime)] px-3 py-1.5 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                >
                  {t("downloadReports")}
                </button>
              </div>
            </div>
          )}

          {hasAnyError && !diagnosisResult && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--accent-amber)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">{t("weCaughtARealErrorIn")}</p>
                <p className="mt-0.5">
                  {t("click")} <strong>{t("explainErrorSuggestFix")}</strong> {t("aboveToSeeWhatWentWrong")}
                </p>
              </div>
            </div>
          )}

          {diagnosisResult && (
            <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs">
              <div className="font-semibold text-[var(--accent-lime)]">
                {t("aiExplanation")}{diagnosisResult.affected_component || t("environment")})
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {diagnosisResult.root_cause}
              </p>
              {diagnosisResult.explanation && (
                <p className="leading-relaxed text-[var(--text-secondary)]">
                  {diagnosisResult.explanation}
                </p>
              )}
              <ReadAloud auto text={[t("aiDiagnosis"), diagnosisResult.root_cause, diagnosisResult.explanation].filter(Boolean).join(". ")} />
              <div className="pt-1">
                {diagnosisResult.proposed_files?.length > 0 ? (
                  <button
                    type="button"
                    onClick={onGoToSuggestedFix}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                  >
                    {t("step3ReviewSuggestedFix")}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToReports}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    {t("goToReports")}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {(prepareResult?.logs || executeResult) && (
            <details className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3.5 text-xs">
              <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">
                {t("showFullTechnicalLogs")}
              </summary>
              {prepareResult?.logs && (
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-[var(--text-secondary)]">
                  {prepareResult.logs}
                </pre>
              )}
              {executeResult && (
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-[var(--text-primary)]">
                  {`STDOUT:\n${executeResult.stdout || "(empty)"}\n\nSTDERR:\n${executeResult.stderr || "(empty)"}`}
                </pre>
              )}
            </details>
          )}
        </div>
      </div>

      {/* Right Column: Clean Project Summary */}
      <aside className="lg:col-span-5">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {t("whatWeFoundInThisProject")}
            </h3>
            <ReadAloud text={summary} auto={!diagnosisResult && !prepareError} />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">{t("language")}</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.languages?.length
                  ? analysis.languages.join(", ")
                  : `Python ${pyValue}`}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">{t("framework")}</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {framework.name}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">{t("packages")}</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.dependencies?.length || 0} {t("found")}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">{t("startupCommand")}</span>
              <div className="mt-1 truncate font-mono font-semibold text-[var(--text-primary)]">
                {execCommand || t("manual")}
              </div>
            </div>
          </div>

          {(sysDeps.length > 0 || envVars.length > 0 || extServices.length > 0 || ports.length > 0) && (
            <div className="space-y-2.5 text-xs">
              {sysDeps.length > 0 && (
                <InsightGroup title={t("osSystemPackages")} items={sysDeps.map((d) => (typeof d === "string" ? d : d.name))} />
              )}
              {envVars.length > 0 && (
                <InsightGroup title={t("environmentVariablesNeeded")} items={envVars.map((v) => (typeof v === "string" ? v : v.name))} />
              )}
              {extServices.length > 0 && (
                <InsightGroup title={t("externalServices")} items={extServices.map((s) => (typeof s === "string" ? s : s.name))} />
              )}
              {ports.length > 0 && (
                <InsightGroup title={t("networkPorts")} items={ports.map((p) => (typeof p !== "object" ? p : String(p.port || p.name)))} />
              )}
            </div>
          )}

          {analysis.dependencies?.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                {t("packagesList")}
              </div>
              <div className="max-h-44 overflow-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)]">
                <ul className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                  {analysis.dependencies.map((dep, idx) => (
                    <li
                      key={`${dep.name}-${idx}`}
                      className="flex items-center justify-between px-3 py-2"
                    >
                      <span className="text-[var(--text-primary)]">
                        {dep.name}{" "}
                        <span className="text-[var(--accent-lime)]">
                          {dep.specifier}
                        </span>
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {dep.source}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function InsightGroup({ title, items }) {
  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
      <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
        {title}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]"
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
