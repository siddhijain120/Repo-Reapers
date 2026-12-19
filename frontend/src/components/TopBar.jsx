import { FileDown, Menu, Moon, Plus, ShieldCheck, Sun } from "lucide-react";

export function TopBar({
  title,
  subtitle,
  theme,
  onToggleTheme,
  hasActiveRun,
  onNewAnalysis,
  onOpenReports,
  onOpenMobileSidebar,
  demoMode,
  onExitDemo,
  authUser,
  onOpenSecurity,
}) {

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/90 backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                {title}
              </h1>
              {demoMode && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-lime)]">
                  DEMO MODE
                  <button
                    type="button"
                    onClick={onExitDemo}
                    className="ml-1 underline hover:opacity-80"
                  >
                    Exit
                  </button>
                </span>
              )}
            </div>
            {subtitle && (
              <p className="truncate text-xs text-[var(--text-muted)]">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenSecurity && (
            <button
              type="button"
              onClick={onOpenSecurity}
              title="Security, RBAC & Audit Trail"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
              <span className="font-mono">
                {authUser ? authUser.role : "Sign In"}
              </span>
            </button>
          )}

          {hasActiveRun && onOpenReports && (
            <button
              type="button"
              onClick={onOpenReports}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <FileDown className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
              Report
            </button>
          )}

          {onNewAnalysis && (
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-lime)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-lime-text)] transition hover:bg-[var(--accent-lime-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Scan</span>
            </button>
          )}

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
        </div>
      </div>
    </header>
  );
}
