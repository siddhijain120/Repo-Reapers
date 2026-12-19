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
    return "Timed Out";
  }
  return exitCode === 0 ? "Passed" : "Error Found";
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
  if (deps.includes("react")) return { name: "React", status: "inferred" };
  return { name: "Standard Project", status: "unknown" };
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
        Submit a GitHub link or ZIP file first to test and diagnose your project.
      </div>
    );
  }

  const pyValue =
    analysis.python_version?.declared ||
    analysis.python_version?.inferred ||
    "3.11 (default)";
  const framework = inferFramework(analysis);

  const installFailed = prepareResult?.dependency_installation_status === "failed";
  const execFailed = Boolean(executeResult && executeResult.execution_status !== "success");
  const execPassed = Boolean(executeResult && executeResult.execution_status === "success");
  const hasAnyError = installFailed || execFailed;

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
    (p) => (typeof p === "string" ? p : String(p.port || p.name || "")) !== "Not detected"
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Column: Clean 3-Step Guided Testing */}
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Test &amp; Diagnose: {analysis.repo_name}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                This is a <strong className="text-[var(--text-primary)]">{framework.name}</strong> ({pyValue}) project
                {(analysis.dependencies || []).length > 0
                  ? ` with ${analysis.dependencies.length} package(s)`
                  : ""}
                .{" "}
                {installFailed
                  ? "Package installation failed — review the AI explanation below to fix it."
                  : execFailed
                    ? "The project hit a runtime error — use Explain Error & Suggest Fix below."
                    : execPassed
                      ? "Everything installed and ran cleanly!"
                      : "Approve Step 1 below to test installing its packages safely."}
              </p>
            </div>
            {execPassed ? (
              <StatusBadge status="verified" label="Working" />
            ) : hasAnyError ? (
              <StatusBadge status="failed" label="Needs Fix" />
            ) : (
              <StatusBadge status="detected" label="Ready to Test" />
            )}
          </div>

          {/* Step 1: Install Packages */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Step 1 — Install Required Packages
                </span>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Creates an isolated test environment and installs the project's dependencies.
                </p>
              </div>
              {prepareResult && (
                <StatusBadge
                  status={installFailed ? "failed" : "verified"}
                  label={installFailed ? "Install Failed" : "Installed"}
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
              <span>I approve installing these packages inside the safe sandbox.</span>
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
                    Installing Packages...
                  </>
                ) : (
                  "Install Packages"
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
                      Analyzing Error...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Explain Error &amp; Suggest Fix
                    </>
                  )}
                </button>
              )}
            </div>
            {prepareError && (
              <p className="text-[var(--accent-red)]">{prepareError}</p>
            )}
          </div>

          {/* Step 2: Run Project (only shown as interactive once Step 1 passes) */}
          {installFailed ? (
            <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                Step 2 — Run the Project (Waiting on Step 1 Fix)
              </span>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Because package installation failed in Step 1, Envix cannot run{" "}
                <code className="font-mono text-[var(--text-primary)]">{execCommand}</code>{" "}
                yet. Click <strong className="text-[var(--text-primary)]">Explain Error &amp; Suggest Fix</strong> above (or{" "}
                <strong className="text-[var(--text-primary)]">Step 3: Review Suggested Fix</strong> below) to fix it first.
              </p>
            </div>
          ) : !prepareResult ? (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-primary)]">
                Step 2 — Run the Project
              </span>
              <p className="mt-1 text-[11px]">
                Complete Step 1 (Install Required Packages) above to unlock running{" "}
                <code className="font-mono text-[var(--text-secondary)]">{execCommand}</code>.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    Step 2 — Run the Project
                  </span>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Confirm or edit the startup command below and run it safely with internet disabled.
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
                <span>I approve running this command in the sandbox.</span>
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
                      Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                      Run Project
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
                        Analyzing Error...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        {hasAnyError ? "Explain Error & Suggest Fix" : "Check with AI"}
                      </>
                    )}
                  </button>
                )}
              </div>
              {executeError && (
                <p className="text-[var(--accent-red)]">{executeError}</p>
              )}
              {diagnosisError && (
                <p className="text-[var(--accent-red)]">{diagnosisError}</p>
              )}
            </div>
          )}

          {/* Outcome Banner & Logs */}
          {execPassed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-4 text-xs">
              <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-lime)]" />
                <div>
                  <p className="font-bold">Everything passed!</p>
                  <p className="text-[var(--text-secondary)]">
                    No fixes are needed. View the verified output or download your setup PDFs.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGoToVerify}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  View Output
                </button>
                <button
                  type="button"
                  onClick={onGoToReports}
                  className="rounded-lg bg-[var(--accent-lime)] px-3 py-1.5 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                >
                  Download Reports
                </button>
              </div>
            </div>
          )}

          {hasAnyError && !diagnosisResult && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--accent-amber)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">We caught a real error in this project.</p>
                <p className="mt-0.5">
                  Click <strong>Explain Error &amp; Suggest Fix</strong> above to see what went wrong in plain English and generate a fix.
                </p>
              </div>
            </div>
          )}

          {diagnosisResult && (
            <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs">
              <div className="font-semibold text-[var(--accent-lime)]">
                AI Explanation ({diagnosisResult.affected_component || "Environment"})
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {diagnosisResult.root_cause}
              </p>
              {diagnosisResult.explanation && (
                <p className="leading-relaxed text-[var(--text-secondary)]">
                  {diagnosisResult.explanation}
                </p>
              )}
              <div className="pt-1">
                {diagnosisResult.proposed_files?.length > 0 ? (
                  <button
                    type="button"
                    onClick={onGoToSuggestedFix}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                  >
                    Step 3: Review Suggested Fix
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToReports}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Go to Reports
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {(prepareResult?.logs || executeResult) && (
            <details className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3.5 text-xs">
              <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">
                Show Full Technical Logs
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
              What We Found in This Project
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">Language</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.languages?.length
                  ? analysis.languages.join(", ")
                  : `Python ${pyValue}`}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">Framework</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {framework.name}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">Packages</span>
              <div className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {analysis.dependencies?.length || 0} found
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
              <span className="text-[var(--text-muted)]">Startup Command</span>
              <div className="mt-1 truncate font-mono font-semibold text-[var(--text-primary)]">
                {execCommand || "Manual"}
              </div>
            </div>
          </div>

          {(sysDeps.length > 0 || envVars.length > 0 || extServices.length > 0 || ports.length > 0) && (
            <div className="space-y-2.5 text-xs">
              {sysDeps.length > 0 && (
                <InsightGroup title="OS System Packages" items={sysDeps.map((d) => (typeof d === "string" ? d : d.name))} />
              )}
              {envVars.length > 0 && (
                <InsightGroup title="Environment Variables Needed" items={envVars.map((v) => (typeof v === "string" ? v : v.name))} />
              )}
              {extServices.length > 0 && (
                <InsightGroup title="External Services" items={extServices.map((s) => (typeof s === "string" ? s : s.name))} />
              )}
              {ports.length > 0 && (
                <InsightGroup title="Network Ports" items={ports.map((p) => (typeof p === "string" ? p : String(p.port || p.name)))} />
              )}
            </div>
          )}

          {analysis.dependencies?.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                Packages List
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
