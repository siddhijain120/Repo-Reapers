import { useMemo, useState } from "react";
import { History, Plus, Search, Trash2 } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export function HistoryScreen({
  history,
  demoMode,
  onClearHistory,
  onNewAnalysis,
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (row) =>
        String(row.repository || "").toLowerCase().includes(q) ||
        String(row.result || "").toLowerCase().includes(q) ||
        String(row.runId || "").toLowerCase().includes(q)
    );
  }, [history, query]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              Run History
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              Completed &amp; Saved Runs
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Stored locally in your browser from real completed runs
              {demoMode ? " (Demo mode active)." : "."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-red)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-lime)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Analysis
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mt-4 relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repository, run ID, or status..."
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
          />
        </div>

        {/* Table or Empty State */}
        {filtered.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-inset)] px-6 py-12 text-center">
            <History className="mb-3 h-7 w-7 text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {history.length === 0
                ? "No real runs recorded yet"
                : "No runs match your search"}
            </p>
            <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
              {history.length === 0
                ? "Run an analysis on a GitHub repository or ZIP upload and it will appear here automatically."
                : "Try clearing your search filter."}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-default)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] font-mono text-[11px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Repository</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Run On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-inset)]">
                {filtered.map((row) => (
                  <tr
                    key={row.runId}
                    className="transition hover:bg-[var(--bg-hover)]"
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-[var(--text-primary)]">
                        {row.repository}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {row.runId}
                        {row.isDemo ? " • Demo" : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={row.resultStatus || "detected"}
                        label={row.result}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {row.attempts || "0/3"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {row.duration || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-muted)]">
                      {row.runOn
                        ? new Date(row.runOn).toLocaleString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
