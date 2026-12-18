import {
  ArrowRight,
  FileCheck2,
  Moon,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { EnvixLogo } from "./EnvixLogo";

const HIGHLIGHTS = [
  {
    icon: Search,
    title: "Detect Issues",
    description:
      "Safely clones public GitHub repositories or ZIP uploads to map dependencies, entry points, and missing requirements without running untrusted code.",
    tag: "Static + Sandbox",
  },
  {
    icon: Sparkles,
    title: "Suggest Fixes",
    description:
      "Sanitizes install and runtime logs, pinpoints the root cause with Groq AI, and displays a clean green/red code diff for you to review.",
    tag: "Human-in-the-Loop",
  },
  {
    icon: RefreshCw,
    title: "Recover & Verify",
    description:
      "Only after you approve, Envix applies the patch inside an isolated Docker container, reinstalls dependencies, and verifies exit code 0.",
    tag: "Up to 3 Retries",
  },
  {
    icon: FileCheck2,
    title: "Get Reports",
    description:
      "Export a Fix Report PDF, a Setup & Run Commands PDF, a Companion ZIP with patched files, and a structured JSON run summary.",
    tag: "PDF + ZIP Export",
  },
];

export function LandingPage({
  theme,
  onToggleTheme,
  onGetStarted,
  onViewDemo,
  onGoSignIn,
  onGoRegister,
  profile,
  backendConnected,
}) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Public Top Navigation */}
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-sidebar)]/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <EnvixLogo size="md" showTag />
            <span className="hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] sm:inline-flex">
              by Repo Reapers
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] sm:inline-flex ${
                backendConnected
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]"
                  : "border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-muted)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendConnected ? "bg-[var(--accent-lime)]" : "bg-[var(--text-muted)]"
                }`}
              />
              {backendConnected ? "Agent Ready" : "Agent Offline"}
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "dark"
                  ? "Switch to Sunlight (Light) mode"
                  : "Switch to Sundown (Dark) mode"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                  <span className="hidden sm:inline">Sunlight</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--accent-info)]" />
                  <span className="hidden sm:inline">Sundown</span>
                </>
              )}
            </button>

            {profile ? (
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)]"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onGoSignIn}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onGoRegister}
                  className="hidden rounded-lg bg-[var(--accent-lime)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)] sm:inline-flex"
                >
                  Register
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3.5 py-1 text-xs font-medium text-[var(--accent-lime)]">
            <span className="font-mono font-bold">&gt;&gt;</span>
            <span>AI-Powered Environment Recovery Platform</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Fix, Setup and Run Your Projects Faster
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            Stop losing hours to broken <code className="font-mono text-[var(--text-primary)]">requirements.txt</code> files,
            Python mismatches, and cryptic tracebacks. Envix inspects your repo in
            an isolated Docker sandbox, explains what broke, and lets you
            approve verified fixes before downloading ready-to-run reports.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-lime)] px-6 py-3 text-sm font-semibold text-[var(--accent-lime-text)] shadow-sm transition hover:bg-[var(--accent-lime-hover)]"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onViewDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <Play className="h-4 w-4 text-[var(--accent-lime)]" />
              View Demo
            </button>
          </div>
        </div>

        {/* 4 Highlight Tiles */}
        <section className="mt-16 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 transition hover:border-[var(--accent-lime-border)]"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      0{idx + 1}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-[var(--border-subtle)] pt-3">
                  <span className="font-mono text-[11px] font-medium text-[var(--accent-lime)]">
                    {item.tag}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Footer Attribution */}
        <footer className="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)]">
          <span>Built by Team Repo Reapers for the 48-Hour Hackathon</span>
          <span className="font-mono">
            Docker-isolated • Approval-gated • Secret-sanitized
          </span>
        </footer>
      </main>
    </div>
  );
}
