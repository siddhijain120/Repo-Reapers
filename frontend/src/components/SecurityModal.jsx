import { t, localLabel } from "../i18n";
import { AlertMessage } from "./ReadAloud";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Lock, ShieldCheck, Trash2, X } from "lucide-react";
import {
  fetchAuditLog,
  fetchSandboxPolicy,
  purgeWorkspaceRun,
} from "../api/client";

export function SecurityModal({
  open,
  onClose,
  currentUser,
  activeRunId,
  onRunPurged,
  onSwitchRole,
}) {
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditError, setAuditError] = useState("");
  const [policy, setPolicy] = useState(null);
  const [actionMessage, setActionMessage] = useState("");

  useEffect(() => {
    if (!open || !currentUser) return;
    setAuditError("");
    setActionMessage("");

    fetchSandboxPolicy()
      .then((data) => setPolicy(data))
      .catch(() => setPolicy(null));

    fetchAuditLog(40)
      .then((data) => setAuditEvents(data.events || []))
      .catch((err) => {
        setAuditEvents([]);
        setAuditError(
          err instanceof Error ? err.message : t("couldNotLoadAuditTrail")
        );
      });
  }, [open, currentUser]);

  const modal = useRef(null);
  useEffect(() => {
    const node = modal.current;
    if (!open) return;
    node.showModal();
    return () => node.close();
  }, [open]);

  if (!open) return null;

  const handleTestPurge = async () => {
    if (!activeRunId) return;
    setActionMessage("");
    try {
      const res = await purgeWorkspaceRun(activeRunId);
      setActionMessage(t("purgedRunLoggedToAuditTrail", res.run_id));
      if (onRunPurged) onRunPurged();
      const updated = await fetchAuditLog(40).catch(() => null);
      if (updated?.events) setAuditEvents(updated.events);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : t("actionBlockedByRBAC")
      );
    }
  };

  return (
    <dialog ref={modal} onCancel={onClose} aria-label={t("securityRBACAuditTrail")}
      className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-2xl bg-transparent text-[var(--text-primary)] backdrop:bg-black/60">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap gap-3 items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-lime)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t("securityRBACAuditTrail")}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {currentUser ? (
                  <>
                    {t("signedInAs")} <strong>{currentUser.username}</strong> {t("role384")}{" "}
                    <code className="font-mono text-[var(--accent-lime)]">
                      {localLabel(currentUser.role)}
                    </code>
                    )
                  </>
                ) : (
                  t("notSignedInToABackend")
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onSwitchRole && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchRole();
                }}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                {currentUser ? t("switchRole") : t("signIn")}
              </button>
            )}
            <button
              type="button"
              aria-label={t("close")}
              onClick={onClose}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!currentUser ? (
          <div className="mt-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--accent-amber)]">
            {t("signInWith")} <strong>{t("developer")}</strong>, <strong>{t("admin")}</strong>{t("or")}{" "}
            <strong>{t("viewer")}</strong> {t("toInspectSandboxPolicyTestRBAC")}
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-xs">
            {policy && (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                  {t("sandboxContainerIsolationRateLimits")}
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-[var(--text-secondary)] sm:grid-cols-3">
                  <div>{t("hostMounts")} {localLabel(String(policy.sandbox_isolation.host_mounts))}</div>
                  <div>{t("dotenvIsolated")} {localLabel(String(policy.sandbox_isolation.dotenv_isolated))}</div>
                  <div>{t("networkDisabled")} {localLabel(String(policy.sandbox_isolation.runtime_network_disabled))}</div>
                  <div>{t("memCap")} {policy.sandbox_isolation.runtime_limits.mem_limit}</div>
                  <div>{t("pidsCap")} {policy.sandbox_isolation.runtime_limits.pids_limit}</div>
                  <div>
                    {t("rateLimit")} {policy.rate_limits_per_minute.heavy}{t("minHeavy")}
                  </div>
                </div>
              </div>
            )}

            {activeRunId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3.5">
                <span className="text-[var(--text-secondary)]">
                  {t("criticalAdminActionTestOnRun")}{" "}
                  <code className="font-mono text-[var(--text-primary)]">
                    {activeRunId}
                  </code>
                  :
                </span>
                <button
                  type="button"
                  onClick={handleTestPurge}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-3 py-1.5 font-semibold text-[var(--accent-red)] hover:opacity-90"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("purgeRunAdminOnly")}
                </button>
              </div>
            )}

            {actionMessage && (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[var(--text-primary)]">
                {actionMessage}
              </div>
            )}

            <div>
              <div className="mb-2 font-semibold text-[var(--text-primary)]">
                {t("auditLogAdminOnly")}
              </div>
              {auditError ? (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-[var(--accent-red)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span><AlertMessage message={auditError} /></span>
                </div>
              ) : auditEvents.length === 0 ? (
                <p className="text-[var(--text-muted)]">{t("noAuditEventsRecordedYet")}</p>
              ) : (
                <div className="max-h-64 overflow-auto rounded-xl border border-[var(--border-default)]">
                  <table className="history-table w-full text-left font-mono text-[11px]">
                    <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                      <tr>
                        <th className="px-3 py-2">{t("actor")}</th>
                        <th className="px-3 py-2">{t("role")}</th>
                        <th className="px-3 py-2">{t("action")}</th>
                        <th className="px-3 py-2">{t("outcome")}</th>
                        <th className="px-3 py-2">{t("code")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-inset)]">
                      {auditEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td data-label={t("actor")} className="px-3 py-1.5 text-[var(--text-primary)]">
                            {ev.actor}
                          </td>
                          <td data-label={t("role")} className="px-3 py-1.5 text-[var(--accent-info)]">
                            {localLabel(ev.role)}
                          </td>
                          <td data-label={t("action")} className="px-3 py-1.5 text-[var(--text-primary)]">
                            {ev.action}
                          </td>
                          <td data-label={t("outcome")} className="px-3 py-1.5 text-[var(--text-secondary)]">
                            {localLabel(ev.outcome)}
                          </td>
                          <td data-label={t("code")} className="px-3 py-1.5">{ev.status_code}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
