import { useEffect, useState } from "react";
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
          err instanceof Error ? err.message : "Could not load audit trail"
        );
      });
  }, [open, currentUser]);

  if (!open) return null;

  const handleTestPurge = async () => {
    if (!activeRunId) return;
    setActionMessage("");
    try {
      const res = await purgeWorkspaceRun(activeRunId);
      setActionMessage(`Purged run ${res.run_id} (logged to audit trail).`);
      if (onRunPurged) onRunPurged();
      const updated = await fetchAuditLog(40).catch(() => null);
      if (updated?.events) setAuditEvents(updated.events);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Action blocked by RBAC"
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-lime)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Security, RBAC &amp; Audit Trail
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {currentUser ? (
                  <>
                    Signed in as <strong>{currentUser.username}</strong> (role:{" "}
                    <code className="font-mono text-[var(--accent-lime)]">
                      {currentUser.role}
                    </code>
                    )
                  </>
                ) : (
                  "Not signed in to a backend JWT session yet."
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
                {currentUser ? "Switch Role" : "Sign In"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!currentUser ? (
          <div className="mt-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4 text-xs text-[var(--accent-amber)]">
            Sign in with <strong>developer</strong>, <strong>admin</strong>, or{" "}
            <strong>viewer</strong> to inspect sandbox policy, test RBAC permissions,
            and view the audit log.
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-xs">
            {policy && (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                  Sandbox Container Isolation &amp; Rate Limits
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-[var(--text-secondary)] sm:grid-cols-3">
                  <div>Host Mounts: {String(policy.sandbox_isolation.host_mounts)}</div>
                  <div>Dotenv Isolated: {String(policy.sandbox_isolation.dotenv_isolated)}</div>
                  <div>Network Disabled: {String(policy.sandbox_isolation.runtime_network_disabled)}</div>
                  <div>Mem Cap: {policy.sandbox_isolation.runtime_limits.mem_limit}</div>
                  <div>PIDs Cap: {policy.sandbox_isolation.runtime_limits.pids_limit}</div>
                  <div>
                    Rate Limit: {policy.rate_limits_per_minute.heavy}/min heavy
                  </div>
                </div>
              </div>
            )}

            {activeRunId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3.5">
                <span className="text-[var(--text-secondary)]">
                  Critical Admin Action Test on run{" "}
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
                  Purge Run (Admin Only)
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
                Audit Log (Admin Only)
              </div>
              {auditError ? (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] p-3 text-[var(--accent-red)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{auditError}</span>
                </div>
              ) : auditEvents.length === 0 ? (
                <p className="text-[var(--text-muted)]">No audit events recorded yet.</p>
              ) : (
                <div className="max-h-64 overflow-auto rounded-xl border border-[var(--border-default)]">
                  <table className="w-full text-left font-mono text-[11px]">
                    <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                      <tr>
                        <th className="px-3 py-2">Actor</th>
                        <th className="px-3 py-2">Role</th>
                        <th className="px-3 py-2">Action</th>
                        <th className="px-3 py-2">Outcome</th>
                        <th className="px-3 py-2">Code</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-inset)]">
                      {auditEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-3 py-1.5 text-[var(--text-primary)]">
                            {ev.actor}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--accent-info)]">
                            {ev.role}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--text-primary)]">
                            {ev.action}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--text-secondary)]">
                            {ev.outcome}
                          </td>
                          <td className="px-3 py-1.5">{ev.status_code}</td>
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
    </div>
  );
}
