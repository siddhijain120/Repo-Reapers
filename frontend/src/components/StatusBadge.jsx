import { localLabel } from "../i18n";
/**
 * Shared status badge using Envix's consistent status vocabulary:
 * detected, inferred, verified, unknown, failed, running, pending, demo.
 */
export function StatusBadge({ status = "unknown", label }) {
  const normalized = String(status || "unknown").toLowerCase();

  const styles = {
    detected:
      "border-[var(--accent-info-border)] bg-[var(--accent-info-soft)] text-[var(--accent-info)]",
    inferred:
      "border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]",
    verified:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]",
    success:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]",
    completed:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]",
    unknown:
      "border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-muted)]",
    pending:
      "border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-muted)]",
    running:
      "border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]",
    failed:
      "border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] text-[var(--accent-red)]",
    timed_out:
      "border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] text-[var(--accent-red)]",
    demo:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]",
  };

  const dotColors = {
    detected: "bg-[var(--accent-info)]",
    inferred: "bg-[var(--accent-amber)]",
    verified: "bg-[var(--accent-lime)]",
    success: "bg-[var(--accent-lime)]",
    completed: "bg-[var(--accent-lime)]",
    running: "bg-[var(--accent-amber)] animate-pulse",
    failed: "bg-[var(--accent-red)]",
    timed_out: "bg-[var(--accent-red)]",
    unknown: "bg-[var(--text-muted)]",
    pending: "bg-[var(--text-muted)]",
    demo: "bg-[var(--accent-lime)]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${styles[normalized] || styles.unknown}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${dotColors[normalized] || dotColors.unknown}`}
      />
      <span>{localLabel(label || normalized)}</span>
    </span>
  );
}
