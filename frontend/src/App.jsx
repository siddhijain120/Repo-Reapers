import { useCallback, useEffect, useState } from "react";
import {
  analyzeRepository,
  analyzeZipArchive,
  executeProject,
  explainWithAI,
  fetchHealth,
  fetchRecoveryAttempts,
  fetchSystemInfo,
  getStoredAuth,
  logoutAuthSession,
  prepareEnvironment,
  recoverProject,
} from "./api/client";
import {
  DEMO_ANALYSIS,
  DEMO_DIAGNOSIS,
  DEMO_EXECUTE_FAILED,
  DEMO_PREPARE,
} from "./api/mockFixtures";
import { AuthPages } from "./components/AuthPages";
import { HistoryScreen } from "./components/HistoryScreen";
import { LandingPage } from "./components/LandingPage";
import { NewAnalysisScreen } from "./components/NewAnalysisScreen";
import { OverviewScreen } from "./components/OverviewScreen";
import { RunsWorkspace } from "./components/RunsWorkspace";
import { SecurityModal } from "./components/SecurityModal";
import { SettingsScreen } from "./components/SettingsScreen";
import { TopBar } from "./components/TopBar";
import { WorkspaceSidebar } from "./components/WorkspaceSidebar";
import {
  clearRunHistory,
  loadPreferences,
  loadProfile,
  loadRunHistory,
  loadTheme,
  savePreferences,
  saveProfile,
  saveTheme,
  upsertRunHistory,
} from "./utils/storage";

export default function App() {
  const [theme, setTheme] = useState(() => loadTheme());
  const [profile, setProfile] = useState(() => loadProfile());
  const [authSessionUser, setAuthSessionUser] = useState(() => getStoredAuth().user);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [preferences, setPreferences] = useState(() => loadPreferences());
  const [history, setHistory] = useState(() => loadRunHistory());

  // Surface view: "landing" | "signin" | "register" | "workspace"
  const [surface, setSurface] = useState("landing");
  // Sidebar navigation inside workspace: "overview" | "new-analysis" | "runs" | "history" | "settings"
  const [activeNav, setActiveNav] = useState("new-analysis");
  // Active sub-stage inside "runs": "progress" | "diagnosis" | "fix" | "recovery" | "reports"
  const [runStage, setRunStage] = useState("progress");
  const [settingsSubTab, setSettingsSubTab] = useState("account");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [demoMode, setDemoMode] = useState(false);

  // Backend health & host system state
  const [healthState, setHealthState] = useState({
    status: "loading",
    data: null,
    error: null,
  });
  const [systemInfoState, setSystemInfoState] = useState({
    status: "loading",
    data: null,
    error: null,
  });

  // Active Run State
  const [sourceType, setSourceType] = useState("github");
  const [runOptions, setRunOptions] = useState(preferences);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisResult, setAnalysisResult] = useState(null);

  const [isPreparing, setIsPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState("");
  const [prepareResult, setPrepareResult] = useState(null);

  const [isExecuting, setIsExecuting] = useState(false);
  const [executeError, setExecuteError] = useState("");
  const [executeResult, setExecuteResult] = useState(null);

  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnosisError, setDiagnosisError] = useState("");
  const [diagnosisResult, setDiagnosisResult] = useState(null);

  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryResult, setRecoveryResult] = useState(null);
  const [recoveryAttempts, setRecoveryAttempts] = useState([]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    saveTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const checkBackendHealth = useCallback(async () => {
    setHealthState((prev) => ({ ...prev, status: "loading", error: null }));
    setSystemInfoState((prev) => ({ ...prev, status: "loading", error: null }));

    const [healthRes, sysRes] = await Promise.allSettled([
      fetchHealth(),
      fetchSystemInfo(),
    ]);

    if (healthRes.status === "fulfilled") {
      setHealthState({ status: "connected", data: healthRes.value, error: null });
    } else {
      setHealthState({
        status: "error",
        data: null,
        error:
          healthRes.reason instanceof Error
            ? healthRes.reason.message
            : "Backend offline",
      });
    }

    if (sysRes.status === "fulfilled") {
      setSystemInfoState({ status: "connected", data: sysRes.value, error: null });
    } else {
      setSystemInfoState({
        status: "error",
        data: null,
        error:
          sysRes.reason instanceof Error
            ? sysRes.reason.message
            : "System inspect failed",
      });
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();
  }, [checkBackendHealth]);

  const resetRunState = useCallback(() => {
    setAnalysisError("");
    setAnalysisResult(null);
    setPrepareError("");
    setPrepareResult(null);
    setExecuteError("");
    setExecuteResult(null);
    setDiagnosisError("");
    setDiagnosisResult(null);
    setRecoveryError("");
    setRecoveryResult(null);
    setRecoveryAttempts([]);
  }, []);

  const recordRunInHistory = useCallback((patch) => {
    setHistory(upsertRunHistory(patch));
  }, []);

  const runAutomatedPipeline = useCallback(
    async (data, options) => {
      if (!data?.run_id || !options?.sandboxApproved) {
        if (preferences.autoAdvance) {
          setTimeout(() => setRunStage("diagnosis"), 450);
        }
        return;
      }

      try {
        setIsPreparing(true);
        const prep = await prepareEnvironment({
          runId: data.run_id,
          approved: true,
          pythonVersion: options?.pythonVersion || null,
        });
        setPrepareResult(prep);
        setIsPreparing(false);

        let exec = null;
        if (prep?.dependency_installation_status !== "failed") {
          setIsExecuting(true);
          const cmd =
            data.candidate_entry_points?.[0]?.command || "python app.py";
          exec = await executeProject({
            runId: data.run_id,
            command: cmd,
            approved: true,
            timeoutSeconds: options?.timeoutSeconds || 30,
          });
          setExecuteResult(exec);
          setIsExecuting(false);
        }

        const hasFailure =
          prep?.dependency_installation_status === "failed" ||
          (exec && exec.execution_status !== "success");

        if (hasFailure) {
          setIsDiagnosing(true);
          const diag = await explainWithAI(data.run_id);
          setDiagnosisResult(diag);
          setIsDiagnosing(false);

          if (diag?.proposed_files?.length > 0) {
            setRunStage("fix");
            return;
          }
          setRunStage("reports");
          return;
        }

        recordRunInHistory({
          runId: data.run_id,
          result: "Verified",
          resultStatus: "verified",
        });
        setRunStage("reports");
      } catch (err) {
        setIsPreparing(false);
        setIsExecuting(false);
        setIsDiagnosing(false);
        setPrepareError(
          err instanceof Error ? err.message : "Automated sandbox check failed"
        );
        setRunStage("diagnosis");
      }
    },
    [preferences.autoAdvance, recordRunInHistory]
  );

  const handleAnalyzeRepo = useCallback(
    async (repoUrl, options) => {
      setDemoMode(false);
      setSourceType("github");
      setRunOptions(options || preferences);
      resetRunState();
      setIsAnalyzing(true);
      setActiveNav("runs");
      setRunStage("progress");

      const startedAt = Date.now();
      try {
        const data = await analyzeRepository(repoUrl);
        setAnalysisResult(data);
        const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
        recordRunInHistory({
          runId: data.run_id,
          repository: data.repo_name,
          result: "Analyzed",
          resultStatus: "detected",
          attempts: "0/3",
          duration: `${durationSec}s`,
          runOn: new Date().toISOString(),
          isDemo: false,
        });
        setIsAnalyzing(false);
        await runAutomatedPipeline(data, options);
      } catch (err) {
        setAnalysisError(
          err instanceof Error ? err.message : "Repository analysis failed"
        );
        setIsAnalyzing(false);
      }
    },
    [preferences, recordRunInHistory, resetRunState, runAutomatedPipeline]
  );

  const handleAnalyzeZip = useCallback(
    async (file, options) => {
      setDemoMode(false);
      setSourceType("zip");
      setRunOptions(options || preferences);
      resetRunState();
      setIsAnalyzing(true);
      setActiveNav("runs");
      setRunStage("progress");

      const startedAt = Date.now();
      try {
        const data = await analyzeZipArchive(file);
        setAnalysisResult(data);
        const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
        recordRunInHistory({
          runId: data.run_id,
          repository: data.repo_name,
          result: data.isFallback ? "Previewed (ZIP)" : "Analyzed",
          resultStatus: data.isFallback ? "inferred" : "detected",
          attempts: "0/3",
          duration: `${durationSec}s`,
          runOn: new Date().toISOString(),
          isDemo: false,
        });
        setIsAnalyzing(false);
        await runAutomatedPipeline(data, options);
      } catch (err) {
        setAnalysisError(
          err instanceof Error ? err.message : "ZIP analysis failed"
        );
        setIsAnalyzing(false);
      }
    },
    [preferences, recordRunInHistory, resetRunState, runAutomatedPipeline]
  );

  const handlePrepare = useCallback(
    async (runId, approved, pythonVersion) => {
      setIsPreparing(true);
      setPrepareError("");
      setPrepareResult(null);
      try {
        const data = await prepareEnvironment({
          runId,
          approved,
          pythonVersion: pythonVersion || runOptions?.pythonVersion || null,
        });
        setPrepareResult(data);
      } catch (err) {
        setPrepareError(
          err instanceof Error ? err.message : "Environment prep failed"
        );
      } finally {
        setIsPreparing(false);
      }
    },
    [runOptions]
  );

  const handleExecute = useCallback(
    async (runId, command, approved, timeoutSeconds) => {
      setIsExecuting(true);
      setExecuteError("");
      setExecuteResult(null);
      try {
        const data = await executeProject({
          runId,
          command,
          approved,
          timeoutSeconds: timeoutSeconds || runOptions?.timeoutSeconds || 30,
        });
        setExecuteResult(data);
        recordRunInHistory({
          runId,
          result:
            data.execution_status === "success" ? "Verified" : "Failed",
          resultStatus:
            data.execution_status === "success" ? "verified" : "failed",
          duration: `${data.duration_seconds ?? "—"}s`,
        });
      } catch (err) {
        setExecuteError(
          err instanceof Error ? err.message : "Execution failed"
        );
      } finally {
        setIsExecuting(false);
      }
    },
    [recordRunInHistory, runOptions]
  );

  const handleDiagnose = useCallback(
    async (runId) => {
      setIsDiagnosing(true);
      setDiagnosisError("");
      setDiagnosisResult(null);
      try {
        const data = await explainWithAI(runId);
        setDiagnosisResult(data);
        recordRunInHistory({
          runId,
          result: "Diagnosed",
          resultStatus: "inferred",
        });
      } catch (err) {
        setDiagnosisError(
          err instanceof Error ? err.message : "AI diagnosis failed"
        );
      } finally {
        setIsDiagnosing(false);
      }
    },
    [recordRunInHistory]
  );

  const handleApproveAndRetry = useCallback(
    async (proposedFiles) => {
      if (!analysisResult) return;
      const nextAttemptNum = recoveryAttempts.length + 1;
      setIsRecovering(true);
      setRecoveryError("");
      setRunStage("recovery");

      try {
        const res = await recoverProject({
          runId: analysisResult.run_id,
          approved: true,
          proposedFiles,
          command:
            executeResult?.command ||
            analysisResult.candidate_entry_points?.[0]?.command ||
            "python app.py",
          pythonVersion: runOptions?.pythonVersion || null,
          timeoutSeconds: runOptions?.timeoutSeconds || 30,
          attemptNumber: nextAttemptNum,
        });

        setRecoveryResult(res);
        const updatedAttempts = [
          ...recoveryAttempts,
          {
            attempt: nextAttemptNum,
            status: res.verified ? "verified" : "failed",
            exit_code: res.exit_code,
          },
        ];
        setRecoveryAttempts(updatedAttempts);

        if (!demoMode && !analysisResult.isDemo) {
          fetchRecoveryAttempts(analysisResult.run_id, updatedAttempts).catch(
            () => null
          );
        }

        recordRunInHistory({
          runId: analysisResult.run_id,
          repository: analysisResult.repo_name,
          result: res.verified ? "Verified" : "Report Ready",
          resultStatus: res.verified ? "verified" : "inferred",
          attempts: `${updatedAttempts.length}/3`,
          duration: `${res.duration_seconds ?? 2.3}s`,
          runOn: new Date().toISOString(),
          isDemo: Boolean(demoMode),
        });
        setRunStage("reports");
      } catch (err) {
        setRecoveryError(
          err instanceof Error ? err.message : "Recovery failed"
        );
      } finally {
        setIsRecovering(false);
      }
    },
    [
      analysisResult,
      demoMode,
      executeResult,
      recordRunInHistory,
      recoveryAttempts,
      runOptions,
    ]
  );

  const handleEnterDemo = useCallback(() => {
    resetRunState();
    setDemoMode(true);
    setSourceType("github");
    setAnalysisResult(DEMO_ANALYSIS);
    setPrepareResult(DEMO_PREPARE);
    setExecuteResult(DEMO_EXECUTE_FAILED);
    setDiagnosisResult(DEMO_DIAGNOSIS);
    setSurface("workspace");
    setActiveNav("runs");
    setRunStage("diagnosis");
  }, [resetRunState]);

  const handleExitDemo = useCallback(() => {
    setDemoMode(false);
    resetRunState();
    setActiveNav("new-analysis");
  }, [resetRunState]);

  const handleAuthenticate = useCallback(
    (newProfile) => {
      saveProfile(newProfile);
      setProfile(newProfile);
      setAuthSessionUser(getStoredAuth().user);
      setSurface("workspace");
      setActiveNav("new-analysis");
      checkBackendHealth();
    },
    [checkBackendHealth]
  );

  const handleLogout = useCallback(() => {
    logoutAuthSession();
    setAuthSessionUser(null);
    setSecurityModalOpen(false);
    saveProfile(null);
    setProfile(null);
    setDemoMode(false);
    setSurface("landing");
  }, []);

  // Screen 1: Public Landing Page
  if (surface === "landing") {
    return (
      <LandingPage
        theme={theme}
        onToggleTheme={toggleTheme}
        profile={profile}
        backendConnected={healthState.status === "connected"}
        onGetStarted={() => {
          setDemoMode(false);
          if (!getStoredAuth().token) {
            setSurface("signin");
          } else {
            setSurface("workspace");
            setActiveNav("new-analysis");
          }
        }}
        onViewDemo={handleEnterDemo}
        onGoSignIn={() => setSurface("signin")}
        onGoRegister={() => setSurface("register")}
      />
    );
  }

  // Screen 2: Sign In & Register Pages
  if (surface === "signin" || surface === "register") {
    return (
      <AuthPages
        mode={surface}
        onSwitchMode={(next) => setSurface(next)}
        onBackHome={() => setSurface("landing")}
        onAuthenticate={handleAuthenticate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Screen 3–11: Workspace Shell
  const pageHeaderMeta = {
    overview: {
      title: "Overview",
      subtitle: "System health, Docker status, and active recovery session",
    },
    "new-analysis": {
      title: "New Analysis",
      subtitle: "Inspect a GitHub repository or upload a project ZIP archive",
    },
    runs: {
      title: analysisResult ? analysisResult.repo_name : "Active Run",
      subtitle: analysisResult
        ? "Guided environment check, AI diagnosis, and verified recovery"
        : "Start a new analysis to inspect, diagnose, and recover a project",
    },
    history: {
      title: "Run History",
      subtitle: "Search completed runs stored locally in your browser",
    },
    settings: {
      title: "Settings",
      subtitle: "Account profile, Sunlight/Sundown theme, and run defaults",
    },
  };

  const currentMeta = pageHeaderMeta[activeNav] || pageHeaderMeta.overview;

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <WorkspaceSidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        hasActiveRun={Boolean(analysisResult)}
        profile={profile}
        onOpenSettingsTab={(tab) => {
          setSettingsSubTab(tab);
          setActiveNav("settings");
        }}
        onLogout={handleLogout}
        onGoLanding={() => setSurface("landing")}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={currentMeta.title}
          subtitle={currentMeta.subtitle}
          theme={theme}
          onToggleTheme={toggleTheme}
          hasActiveRun={Boolean(analysisResult)}
          onNewAnalysis={() => setActiveNav("new-analysis")}
          onOpenReports={() => {
            setActiveNav("runs");
            setRunStage("reports");
          }}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          demoMode={demoMode}
          onExitDemo={handleExitDemo}
          authUser={authSessionUser}
          onOpenSecurity={() => {
            if (!authSessionUser) {
              setSurface("signin");
            } else {
              setSecurityModalOpen(true);
            }
          }}
        />

        <SecurityModal
          open={securityModalOpen}
          onClose={() => setSecurityModalOpen(false)}
          currentUser={authSessionUser}
          activeRunId={analysisResult?.run_id || null}
          onRunPurged={resetRunState}
          onSwitchRole={() => setSurface("signin")}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {activeNav === "overview" && (
            <OverviewScreen
              healthState={healthState}
              systemInfoState={systemInfoState}
              analysis={analysisResult}
              recoveryResult={recoveryResult}
              historyCount={history.length}
              onStartNewAnalysis={() => setActiveNav("new-analysis")}
              onOpenCurrentRun={() => setActiveNav("runs")}
              onOpenHistory={() => setActiveNav("history")}
            />
          )}

          {activeNav === "new-analysis" && (
            <NewAnalysisScreen
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              defaultOptions={preferences}
              onAnalyzeRepo={handleAnalyzeRepo}
              onAnalyzeZip={handleAnalyzeZip}
            />
          )}

          {activeNav === "runs" && (
            <RunsWorkspace
              runStage={runStage}
              onSelectRunStage={setRunStage}
              sourceType={sourceType}
              isAnalyzing={isAnalyzing}
              analysis={analysisResult}
              analysisError={analysisError}
              onBackToNewAnalysis={() => setActiveNav("new-analysis")}
              prepareResult={prepareResult}
              isPreparing={isPreparing}
              prepareError={prepareError}
              onPrepare={handlePrepare}
              executeResult={executeResult}
              isExecuting={isExecuting}
              executeError={executeError}
              onExecute={handleExecute}
              diagnosisResult={diagnosisResult}
              isDiagnosing={isDiagnosing}
              diagnosisError={diagnosisError}
              onDiagnose={handleDiagnose}
              recoveryAttempts={recoveryAttempts}
              recoveryResult={recoveryResult}
              isRecovering={isRecovering}
              recoveryError={recoveryError}
              onApproveAndRetry={handleApproveAndRetry}
              onRejectFix={() => {}}
              defaultOptions={preferences}
            />
          )}

          {activeNav === "history" && (
            <HistoryScreen
              history={demoMode ? history : history.filter((h) => !h.isDemo)}
              demoMode={demoMode}
              onClearHistory={() => setHistory(clearRunHistory())}
              onNewAnalysis={() => setActiveNav("new-analysis")}
            />
          )}

          {activeNav === "settings" && (
            <SettingsScreen
              activeSubTab={settingsSubTab}
              onChangeSubTab={setSettingsSubTab}
              theme={theme}
              onSetTheme={setTheme}
              profile={profile}
              onSaveProfile={(next) => {
                saveProfile(next);
                setProfile(next);
              }}
              preferences={preferences}
              onSavePreferences={(next) => {
                savePreferences(next);
                setPreferences(next);
              }}
              onClearHistory={() => setHistory(clearRunHistory())}
            />
          )}
        </main>
      </div>
    </div>
  );
}
