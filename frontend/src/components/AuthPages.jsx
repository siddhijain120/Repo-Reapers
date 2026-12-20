import { t, LanguageSwitcher } from "../i18n";
import { AlertMessage } from "./ReadAloud";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { loginUser, registerUser } from "../api/client";
import { EnvixLogo } from "./EnvixLogo";

export function AuthPages({
  mode,
  onSwitchMode,
  onBackHome,
  onAuthenticate,
  theme,
  onToggleTheme,
}) {
  const isRegister = mode === "register";

  // Sign-In state (never pre-fill or hardcode passwords)
  const [selectedRoleOption, setSelectedRoleOption] = useState("developer");
  const [loginUsername, setLoginUsername] = useState("developer");
  const [loginPassword, setLoginPassword] = useState("");

  // Register state
  const [regDisplayName, setRegDisplayName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regRole, setRegRole] = useState("developer");
  const [regPassword, setRegPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRoleDropdownChange = (value) => {
    setSelectedRoleOption(value);
    setError("");
    setLoginPassword("");
    if (value === "custom") {
      setLoginUsername("");
    } else {
      setLoginUsername(value);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (isRegister) {
      const cleanUser = regUsername.trim().toLowerCase();
      if (!cleanUser || cleanUser.length < 2) {
        setError(t("usernameMustBeAtLeast2"));
        return;
      }
      if (!regPassword || regPassword.length < 6) {
        setError(t("passwordMustBeAtLeast6"));
        return;
      }

      setLoading(true);
      try {
        const res = await registerUser({
          username: cleanUser,
          password: regPassword,
          displayName: regDisplayName.trim() || cleanUser,
          role: regRole,
        });
        const user = res.user;
        onAuthenticate({
          name: user.display_name || user.username,
          username: user.username,
          role: user.role,
          email: `${user.username}@reporeapers.dev`,
          team: "Repo Reapers",
          permissions: user.permissions || [],
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : t("registrationFailed"));
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanUser = loginUsername.trim().toLowerCase();
    if (!cleanUser || !loginPassword) {
      setError(t("enterBothAUsernameAndPassword"));
      return;
    }

    setLoading(true);
    try {
      const res = await loginUser(cleanUser, loginPassword);
      const user = res.user;
      onAuthenticate({
        name: user.display_name || user.username,
        username: user.username,
        role: user.role,
        email: `${user.username}@reporeapers.dev`,
        team: "Repo Reapers",
        permissions: user.permissions || [],
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("authenticationFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Minimal Header */}
      <header className="flex flex-wrap gap-3 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToLanding")}
        </button>

        <EnvixLogo size="sm" />
        <LanguageSwitcher />

        <button
          type="button"
          aria-label={t("toggle")}
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[var(--accent-info)]" />
          )}
        </button>
      </header>

      {/* Centered Auth Card */}
      <main className="flex min-w-0 flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 shadow-xl sm:p-8">
          <div className="mb-6">
            <EnvixLogo size="md" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {isRegister ? t("createAnEnvixAccount") : t("signInToEnvix")}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {isRegister
                ? t("registerADeveloperOrViewerAccount")
                : t("selectARoleFromTheDropdown")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister ? (
              <>
                <div>
                  <label
                    htmlFor="reg-name"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("displayName")}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      id="reg-name"
                      type="text"
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="Prasanna (Repo Reapers)"
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-username"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("username")}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      id="reg-username"
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="prasanna"
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-role"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("role")}
                  </label>
                  <select
                    id="reg-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    <option value="developer">
                      {t("developerAnalyzeDockerAIExport")}
                    </option>
                    <option value="viewer">
                      {t("viewerReadOnlyReportsHistory")}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("passwordMin6Characters")}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      id="reg-password"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="login-role-select"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("selectRoleAccount")}
                  </label>
                  <select
                    id="login-role-select"
                    value={selectedRoleOption}
                    onChange={(e) => handleRoleDropdownChange(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    <option value="developer">
                      {t("developerAnalyzeDockerAIExport84")}
                    </option>
                    <option value="admin">
                      {t("adminFullAccessAuditLogPurge")}
                    </option>
                    <option value="viewer">
                      {t("viewerReadOnlyHistoryReports")}
                    </option>
                    <option value="custom">
                      {t("registeredUsernameCustomAccount")}
                    </option>
                  </select>
                </div>

                {selectedRoleOption === "custom" && (
                  <div>
                    <label
                      htmlFor="login-username"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {t("username")}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                      <input
                        id="login-username"
                        type="text"
                        value={loginUsername}
                        onChange={(e) => setLoginUsername(e.target.value)}
                        placeholder={t("enterRegisteredUsername")}
                        className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t("password")}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      id="login-password"
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t("enterConfiguredPassword")}
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="rounded-lg border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-3 py-2 text-xs text-[var(--accent-red)]">
                <AlertMessage message={error} />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)] disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {isRegister ? t("createAccountSignIn") : t("signInToWorkspace")}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            <strong className="text-[var(--text-secondary)]">{t("rbacTokenSecurity")}</strong>{" "}
            {t("builtInRolePasswordsAreRead")} <code className="font-mono">backend/.env</code> {t("noHardcodedFallbackPasswordsTokensAre")} <code className="font-mono">sessionStorage</code>.
          </div>

          <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
            {isRegister ? (
              <>
                {t("alreadyHaveAnAccount")}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    onSwitchMode("signin");
                  }}
                  className="font-semibold text-[var(--accent-lime)] hover:underline"
                >
                  {t("signIn")}
                </button>
              </>
            ) : (
              <>
                {t("newToEnvix")}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    onSwitchMode("register");
                  }}
                  className="font-semibold text-[var(--accent-lime)] hover:underline"
                >
                  {t("register")}
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
