import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";

function formatExitLabel(exitCode, timedOut = false) {
  if (timedOut || exitCode === null || exitCode === undefined) {
    return "Timed Out";
  }
  return exitCode === 0 ? "Passed (Exit 0)" : `Failed (Exit ${exitCode})`;
}

function inferFramework(analysis) {
  if (analysis?.framework?.name) {
    return {
      name: analysis.framework.name,
      status: analysis.framework.status || "inferred",
    };
  }
  const deps = (analysis?.dependencies || []).map((d) =>
    String(d.name || "").toLowerCase()
  );
  if (deps.includes("fastapi")) return { name: "FastAPI", status: "inferred" };
  if (deps.includes("flask")) return { name: "Flask", status: "inferred" };
  if (deps.includes("django")) return { name: "Django", status: "inferred" };
  if (deps.includes("streamlit")) return { name: "Streamlit", status: "inferred" };
  if (deps.includes("pytest")) return { name: "Pytest / CLI", status: "inferred" };
  return { name: "Python Script / Unknown", status: "unknown" };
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
        Analyze a repository first to see Diagnosis and Project Insights.
      </div>
    );
  }

  const pyStatus = analysis.python_version?.status || "unknown";
  const pyValue =
    analysis.python_version?.declared ||
    analysis.python_version?.inferred ||
    "Not declared";
  const framework = inferFramework(analysis);

  const issuesList = [
    ...(diagnosisResult?.root_cause ? [diagnosisResult.root_cause] : []),
    ...(executeResult?.failure_details ? [executeResult.failure_details] : []),
    ...(prepareResult?.error_details ? [prepareResult.error_details] : []),
    ...(analysis.warnings || []),
  ];

  const sysDeps = analysis.system_dependencies || [
    { name: "Not statically declared", status: "unknown" },
  ];
  const envVars = analysis.env_vars || [
    { name: "None detected in config", status: "unknown" },
  ];
  const extServices = analysis.external_services || [
    { name: "None detected", status: "unknown" },
  ];
  const ports = analysis.ports || [{ port: "Not detected", status: "unknown" }];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Column: Error Card & Real Sandbox / AI Triggers */}
      <div className="space-y-5 lg:col-span-7">
        {analysis.isFallback && (
          <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3.5 text-xs text-[var(--accent-amber)]">
            <strong>Preview Notice:</strong> {analysis.fallbackReason}
          </div>
        )}

        {/* Detected Issue / Error Card */}
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] text-[var(--accent-red)]">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Environment Diagnosis
                </h2>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  {analysis.repo_name} • run {analysis.run_id}
                </p>
              </div>
            </div>
            <StatusBadge
              status={
                diagnosisResult?.ai_available
                  ? "detected"
                  : executeResult?.execution_status === "failed"
                    ? "failed"
                    : "inferred"
              }
              label={
                diagnosisResult?.ai_available
                  ? "ai diagnosed"
                  : executeResult?.execution_status || "static scan"
              }
            />
          </div>

          {/* Primary AI Root Cause Card or Static Warnings */}
          {diagnosisResult ? (
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-4">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-red)]">
                  Detected Issue • {diagnosisResult.affected_component || "Environment"}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  {diagnosisResult.root_cause}
                </p>
                {diagnosisResult.explanation && (
                  <p className="mt-2 leading-relaxed text-[var(--text-secondary)]">
                    {diagnosisResult.explanation}
                  </p>
                )}
              </div>

              {diagnosisResult.evidence?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                    Evidence from Sanitized Logs
                  </h3>
                  <ul className="space-y-1.5 font-mono text-[11px] text-[var(--accent-amber)]">
                    {diagnosisResult.evidence.map((line, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2"
                      >
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                {diagnosisResult.proposed_files?.length > 0 ? (
                  <button
                    type="button"
                    onClick={onGoToSuggestedFix}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                  >
                    Review Suggested Fix Diff
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToReports}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    View Reports
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4 text-xs">
              {issuesList.length > 0 ? (
                <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4">
                  <div className="font-mono text-[11px] font-semibold uppercase text-[var(--accent-amber)]">
                    Initial Findings
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--text-primary)]">
                    {issuesList.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-[var(--text-muted)]">
                  Static scan succeeded with zero warnings. Run Docker setup
                  below to verify runtime behavior or request Groq AI diagnosis.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Real Backend Approval-Gated Sandbox Runner */}
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Box className="h-4 w-4 text-[var(--accent-lime)]" />
              Docker Sandbox &amp; Groq AI Check
            </h3>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              Approval-gated
            </span>
          </div>

          {/* Step A: Prepare Docker & Install Deps */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                1. Prepare Container &amp; Install Dependencies
              </span>
              {prepareResult && (
                <StatusBadge
                  status={
                    prepareResult.dependency_installation_status === "failed"
                      ? "failed"
                      : "verified"
                  }
                  label={formatExitLabel(prepareResult.exit_code)}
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
              <span>
                <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-[var(--accent-amber)]" />
                Approve running <code className="font-mono">pip install</code> inside isolated Docker.
              </span>
            </label>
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-3.5 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
            >
              {isPreparing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Preparing Docker...
                </>
              ) : (
                "Approve & Install Dependencies"
              )}
            </button>
            {prepareError && (
              <p className="text-[var(--accent-red)]">{prepareError}</p>
            )}
          </div>

          {/* Step B: Execute Command */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                2. Execute Entry Point in Container
              </span>
              {executeResult && (
                <StatusBadge
                  status={
                    executeResult.execution_status === "success"
                      ? "verified"
                      : "failed"
                  }
                  label={formatExitLabel(
                    executeResult.exit_code,
                    executeResult.timed_out
                  )}
                />
              )}
            </div>
            <input
              type="text"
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
              <span>Approve executing this command in network-disabled Docker.</span>
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!prepareResult || !execApproved || !execCommand.trim() || isExecuting}
                onClick={() =>
                  onExecute(
                    analysis.run_id,
                    execCommand,
                    execApproved,
                    defaultOptions?.defaultTimeout || 30
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {isExecuting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                    Run Project
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={(!prepareResult && !executeResult) || isDiagnosing}
                onClick={() => onDiagnose(analysis.run_id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-3.5 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
              >
                {isDiagnosing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Diagnosing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Diagnose with Groq AI
                  </>
                )}
              </button>
            </div>
            {executeError && (
              <p className="text-[var(--accent-red)]">{executeError}</p>
            )}
            {diagnosisError && (
              <p className="text-[var(--accent-red)]">{diagnosisError}</p>
            )}
          </div>

          {/* Plain-English Next Step & Captured Logs */}
          {(prepareResult || executeResult) && (
            <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
              {prepareResult?.dependency_installation_status === "failed" ||
              (executeResult && executeResult.execution_status !== "success") ? (
                <div className="rounded-lg border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-[var(--accent-amber)]">
                  <strong>Error Caught (Exit Code 1 = Failure):</strong> Your
                  project hit a real error inside Docker. Click{" "}
                  <strong>Diagnose with Groq AI</strong> above to get a
                  plain-English explanation and a downloadable fix.
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-3 text-[var(--text-primary)]">
                  <span>
                    <strong>Looking good (Exit Code 0 = Success)!</strong>{" "}
                    {executeResult
                      ? "Your project ran cleanly in Docker."
                      : "Dependencies installed! Now run Step 2 above to test executing the project."}
                  </span>
                  {executeResult && (
                    <button
                      type="button"
                      onClick={onGoToReports}
                      className="rounded-lg bg-[var(--accent-lime)] px-3 py-1.5 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                    >
                      View Reports
                    </button>
                  )}
                </div>
              )}

              {prepareResult?.logs && (
                <details className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-3">
                  <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">
                    View Dependency Installation Logs ({formatExitLabel(prepareResult.exit_code)})
                  </summary>
                  <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-[var(--text-secondary)]">
                    {prepareResult.logs}
                  </pre>
                </details>
              )}

              {executeResult && (
                <details open className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-3">
                  <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">
                    View Runtime Output ({formatExitLabel(executeResult.exit_code, executeResult.timed_out)})
                  </summary>
                  <div className="mt-2 space-y-2 font-mono text-[11px]">
                    <div>
                      <span className="text-[var(--accent-lime)]">STDOUT:</span>
                      <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-[var(--text-primary)]">
                        {executeResult.stdout || "(empty)"}
                      </pre>
                    </div>
                    {executeResult.stderr && (
                      <div>
                        <span className="text-[var(--accent-red)]">STDERR:</span>
                        <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-[var(--accent-red)]">
                          {executeResult.stderr}
                        </pre>
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Project Insights Card */}
      <aside className="lg:col-span-5">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Project Insights
            </h3>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              Facts &amp; Status
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[var(--text-muted)]">Language</span>
                <StatusBadge status={pyStatus} />
              </div>
              <div className="mt-1.5 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.languages?.length
                  ? analysis.languages.join(", ")
                  : `Python ${pyValue}`}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[var(--text-muted)]">Framework</span>
                <StatusBadge status={framework.status} />
              </div>
              <div className="mt-1.5 font-mono font-semibold text-[var(--text-primary)]">
                {framework.name}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[var(--text-muted)]">Dependencies</span>
                <StatusBadge
                  status={
                    (analysis.dependencies?.length || 0) > 0
                      ? "detected"
                      : "unknown"
                  }
                />
              </div>
              <div className="mt-1.5 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.dependencies?.length || 0} package(s)
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[var(--text-muted)]">Issues Found</span>
                <StatusBadge
                  status={issuesList.length > 0 ? "detected" : "verified"}
                />
              </div>
              <div className="mt-1.5 font-mono font-semibold text-[var(--text-primary)]">
                {issuesList.length} issue(s)
              </div>
            </div>
          </div>

          {/* Extra Insight Rows: system_dependencies, env_vars, external_services, ports */}
          <div className="space-y-3 text-xs">
            <InsightGroup
              title="OS System Packages"
              items={sysDeps.map((d) => ({
                label: typeof d === "string" ? d : d.name,
                status: typeof d === "string" ? "detected" : d.status || "unknown",
              }))}
            />
            <InsightGroup
              title="Environment Variables"
              items={envVars.map((v) => ({
                label: typeof v === "string" ? v : v.name,
                status: typeof v === "string" ? "detected" : v.status || "unknown",
              }))}
            />
            <InsightGroup
              title="External Services"
              items={extServices.map((s) => ({
                label: typeof s === "string" ? s : s.name,
                status: typeof s === "string" ? "detected" : s.status || "unknown",
              }))}
            />
            <InsightGroup
              title="Network Ports"
              items={ports.map((p) => ({
                label: typeof p === "string" ? p : String(p.port || p.name || "—"),
                status: typeof p === "string" ? "inferred" : p.status || "unknown",
              }))}
            />
          </div>

          {analysis.dependencies?.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                Detected Packages
              </div>
              <div className="max-h-40 overflow-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)]">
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
      <div className="mb-2 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
        {title}
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1"
          >
            <span className="font-mono text-[11px] text-[var(--text-primary)]">
              {item.label}
            </span>
            <StatusBadge status={item.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
