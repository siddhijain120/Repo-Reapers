import { Menu, Moon, RefreshCw, Sun } from "lucide-react";

function Pill({ label, ok }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-[var(--accent-lime)]" : "bg-[var(--accent-red)]"
        }`}
      />
      {label}
    </span>
  );
}

export function TopBar({
  title,
  subtitle,
  theme,
  onToggleTheme,
  healthState,
  systemInfoState,
  onRefresh,
  onOpenMobileSidebar,
  demoMode,
  onExitDemo,
}) {
  const isLoading =
    healthState.status === "loading" || systemInfoState.status === "loading";
  const sys = systemInfoState.data;
  const connected = healthState.status === "connected";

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
          <div className="hidden items-center gap-1.5 xl:flex">
            <Pill label={connected ? "API Online" : "API Offline"} ok={connected} />
            {sys && (
              <>
                <Pill
                  label={`Py ${sys.python?.version || "?"}`}
                  ok={Boolean(sys.python?.installed)}
                />
                <Pill
                  label="Docker"
                  ok={Boolean(sys.docker_engine?.connected)}
                />
              </>
            )}
          </div>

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

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            title="Refresh backend & Docker status"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2 text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
