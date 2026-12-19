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

const BUILTIN_ROLE_PASSWORDS = {
  developer: "dev-pass-123",
  admin: "admin-pass-123",
  viewer: "viewer-pass-123",
};

export function AuthPages({
  mode,
  onSwitchMode,
  onBackHome,
  onAuthenticate,
  theme,
  onToggleTheme,
}) {
  const isRegister = mode === "register";

  // Sign-In state
  const [selectedRoleOption, setSelectedRoleOption] = useState("developer");
  const [loginUsername, setLoginUsername] = useState("developer");
  const [loginPassword, setLoginPassword] = useState(BUILTIN_ROLE_PASSWORDS.developer);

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
    if (value === "custom") {
      setLoginUsername("");
      setLoginPassword("");
    } else {
      setLoginUsername(value);
      setLoginPassword(BUILTIN_ROLE_PASSWORDS[value] || "");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (isRegister) {
      const cleanUser = regUsername.trim().toLowerCase();
      if (!cleanUser || cleanUser.length < 2) {
        setError("Username must be at least 2 characters (letters, numbers, '-' or '_').");
        return;
      }
      if (!regPassword || regPassword.length < 6) {
        setError("Password must be at least 6 characters.");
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
        setError(err instanceof Error ? err.message : "Registration failed");
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanUser = loginUsername.trim().toLowerCase();
    if (!cleanUser || !loginPassword) {
      setError("Enter both a username and password.");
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
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Minimal Header */}
      <header className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Landing
        </button>

        <EnvixLogo size="sm" />

        <button
          type="button"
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
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 shadow-xl sm:p-8">
          <div className="mb-6">
            <EnvixLogo size="md" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {isRegister ? "Create an Envix Account" : "Sign in to Envix"}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {isRegister
                ? "Register a Developer or Viewer account. Passwords are salted & hashed with scrypt on the backend."
                : "Select a role from the dropdown or sign in with a registered username."}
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
                    Display Name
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
                    Username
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
                    Role
                  </label>
                  <select
                    id="reg-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    <option value="developer">
                      developer (Analyze, Docker, AI, Export)
                    </option>
                    <option value="viewer">
                      viewer (Read-Only Reports &amp; History)
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Password (min 6 characters)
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
                    Select Role / Account
                  </label>
                  <select
                    id="login-role-select"
                    value={selectedRoleOption}
                    onChange={(e) => handleRoleDropdownChange(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
                  >
                    <option value="developer">
                      developer — Analyze, Docker, AI &amp; Export
                    </option>
                    <option value="admin">
                      admin — Full Access + Audit Log + Purge
                    </option>
                    <option value="viewer">
                      viewer — Read-Only History &amp; Reports
                    </option>
                    <option value="custom">
                      Registered Username (Custom Account)
                    </option>
                  </select>
                </div>

                {selectedRoleOption === "custom" && (
                  <div>
                    <label
                      htmlFor="login-username"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Username
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                      <input
                        id="login-username"
                        type="text"
                        value={loginUsername}
                        onChange={(e) => setLoginUsername(e.target.value)}
                        placeholder="Enter registered username"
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
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      id="login-password"
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="rounded-lg border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-3 py-2 text-xs text-[var(--accent-red)]">
                {error}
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
              {isRegister ? "Create Account & Sign In" : "Sign In to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            <strong className="text-[var(--text-secondary)]">RBAC &amp; Token Security:</strong>{" "}
            Tokens are signed server-side and stored only in{" "}
            <code className="font-mono">sessionStorage</code>. Wrong-role actions
            return <code className="font-mono">403</code> and are recorded in the audit log.
          </div>

          <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
            {isRegister ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    onSwitchMode("signin");
                  }}
                  className="font-semibold text-[var(--accent-lime)] hover:underline"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                New to Envix?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    onSwitchMode("register");
                  }}
                  className="font-semibold text-[var(--accent-lime)] hover:underline"
                >
                  Register
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
