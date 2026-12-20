import { AlertMessage } from "./ReadAloud";
import { t, useLanguage, localLabel } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, ExternalLink, History, Plus, Search, Trash2 } from "lucide-react";
import { downloadReproducibleZip, fetchRepoHistory, getBadgeSvgUrl } from "../api/client";
import { StatusBadge } from "./StatusBadge";

export function HistoryScreen({
  history,
  onClearHistory,
  onNewAnalysis,
}) {
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [backendHistory, setBackendHistory] = useState([]);

  useEffect(() => {
    fetchRepoHistory()
      .then((data) => setBackendHistory(data.items || []))
      .catch(err => setError(err.message));
  }, []);

  const lang = useLanguage();
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (row) =>
        String(row.repository || "").toLowerCase().includes(q) ||
        String(localLabel(row.result || "")).toLowerCase().includes(q) ||
        String(row.runId || "").toLowerCase().includes(q)
    );
  }, [history, query, lang]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              {t("runHistory")}
            </span>
            <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
              {t("completedSavedRuns")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t("storedLocallyInYourBrowserFrom")}.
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
                {t("clear")}
              </button>
            )}
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-lime)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("newAnalysis")}
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mt-4 relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input aria-label={t("searchRepositoryRunIDOrStatus")}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchRepositoryRunIDOrStatus")}
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-lime)] focus:outline-none"
          />
        </div>

        {/* Table or Empty State */}
        {filtered.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-inset)] px-6 py-12 text-center">
            <History className="mb-3 h-7 w-7 text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {history.length === 0
                ? t("noRealRunsRecordedYet")
                : t("noRunsMatchYourSearch")}
            </p>
            <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
              {history.length === 0
                ? t("runAnAnalysisOnAGitHub")
                : t("tryClearingYourSearchFilter")}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-default)]">
            <table className="history-table w-full border-collapse text-left text-xs">
              <thead className="border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] font-mono text-[11px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">{t("repository")}</th>
                  <th className="px-4 py-3">{t("result")}</th>
                  <th className="px-4 py-3">{t("attempts")}</th>
                  <th className="px-4 py-3">{t("duration")}</th>
                  <th className="px-4 py-3">{t("runOn")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-inset)]">
                {filtered.map((row) => (
                  <tr
                    key={row.runId}
                    className="transition hover:bg-[var(--bg-hover)]"
                  >
                    <td data-label={t("repository")} className="px-4 py-3">
                      <div className="font-mono font-semibold text-[var(--text-primary)]">
                        {row.repository}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {row.runId}
                      </div>
                    </td>
                    <td data-label={t("result")} className="px-4 py-3">
                      <StatusBadge
                        status={row.resultStatus || "detected"}
                        label={row.result}
                      />
                    </td>
                    <td data-label={t("attempts")} className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {row.attempts || "0/3"}
                    </td>
                    <td data-label={t("duration")} className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {row.duration || "—"}
                    </td>
                    <td data-label={t("runOn")} className="px-4 py-3 font-mono text-[var(--text-muted)]">
                      {row.runOn
                        ? new Date(row.runOn).toLocaleString(lang)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {error && <AlertMessage message={error} />}
      {/* Backend Fixed & Verified Repositories with Links & Badges (R3) */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
              {t("fixedRepositories")}
            </span>
            <h3 className="mt-1 text-base font-bold text-[var(--text-primary)]">
              {t("reproducibleEnvironmentsStatusBadges")}
            </h3>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {backendHistory.filter((i) => i.run_succeeded || i.fixed).length} {t("verified195")} {backendHistory.length} {t("workspaceRunS")}
          </span>
        </div>

        {backendHistory.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            {t("signInAndRunOrExport")}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] text-xs">
            {backendHistory.map((item) => (
              <li
                key={item.run_id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={item.repo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--accent-info)] hover:underline"
                    >
                      {item.repo_name}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {item.run_succeeded && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-lime)]">
                        <CheckCircle2 className="h-3 w-3" />
                        {t("runsSuccessfully")}
                      </span>
                    )}
                    <img
                      src={getBadgeSvgUrl(item.run_id)}
                      alt={t("envixStatusBadgeFor", item.repo_name)}
                      className="h-5"
                    />
                  </div>
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    {t("run")} {item.run_id}
                    {item.selected_image ? ` • ${item.selected_image}` : ""}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={item.links?.codespaces_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Codespaces
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => downloadReproducibleZip(item.run_id).catch(err => setError(err.message))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-lime)] px-2.5 py-1.5 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
                  >
                    <Download className="h-3 w-3" />
                    {t("exportZIP")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
