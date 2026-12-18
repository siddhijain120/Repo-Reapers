import { useState } from "react";
import { ArrowLeft, ArrowRight, Lock, Mail, Moon, Sun, User } from "lucide-react";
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
  const [name, setName] = useState(isRegister ? "" : "Siddhi");
  const [email, setEmail] = useState(isRegister ? "" : "siddhi@reporeapers.dev");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanName = isRegister
      ? name.trim()
      : name.trim() || cleanEmail.split("@")[0] || "Developer";

    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (isRegister && !cleanName) {
      setError("Please enter your display name.");
      return;
    }

    setError("");
    onAuthenticate({
      name: cleanName,
      email: cleanEmail,
      team: "Repo Reapers",
      createdAt: new Date().toISOString(),
    });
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
              {isRegister ? "Create your workspace profile" : "Sign in to Envix"}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {isRegister
                ? "Save your name and email locally in your browser so your initials and run history stay organized."
                : "Enter your local profile details to jump into the Envix workspace."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Siddhi (Repo Reapers)"
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Workspace Passcode (optional local preview)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-3 py-2 text-xs text-[var(--accent-red)]">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)]"
            >
              {isRegister ? "Create Local Profile" : "Continue to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            <strong className="text-[var(--text-secondary)]">Local-only UI profile:</strong>{" "}
            Stored only in your browser&apos;s <code className="font-mono">localStorage</code>{" "}
            for sidebar initials and preferences (no server-side authentication).
          </div>

          <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
            {isRegister ? (
              <>
                Already have a local profile?{" "}
                <button
                  type="button"
                  onClick={() => onSwitchMode("signin")}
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
                  onClick={() => onSwitchMode("register")}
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
