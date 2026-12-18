/**
 * Envix Brand Logo: lime double chevron (>>) + "Envix" wordmark.
 */
export function EnvixLogo({ size = "md", showTag = false }) {
  const iconSizes = {
    sm: "h-7 w-7 text-xs",
    md: "h-8 w-8 text-sm",
    lg: "h-10 w-10 text-base",
  };
  const textSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-xl",
  };

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-lg border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] font-mono font-bold tracking-tighter text-[var(--accent-lime)] ${iconSizes[size] || iconSizes.md}`}
        aria-hidden="true"
      >
        &gt;&gt;
      </span>
      <span className="flex items-center gap-2">
        <span
          className={`font-bold tracking-tight text-[var(--text-primary)] ${textSizes[size] || textSizes.md}`}
        >
          Envix
        </span>
        {showTag && (
          <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
            v0.1
          </span>
        )}
      </span>
    </span>
  );
}
