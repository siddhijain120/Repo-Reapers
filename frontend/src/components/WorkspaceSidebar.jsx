import { t } from "../i18n";
import { useState } from "react";
import {
  Activity,
  ChevronUp,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  User,
  X,
} from "lucide-react";
import { getInitials } from "../utils/storage";
import { EnvixLogo } from "./EnvixLogo";

const NAV_ITEMS = [
  { id: "overview", label: "overview", icon: LayoutDashboard },
  { id: "new-analysis", label: "newAnalysisLink", icon: Plus, isPrimaryCta: true },
  { id: "runs", label: "runs", icon: Activity },
  { id: "history", label: "history", icon: History },
  { id: "settings", label: "settings", icon: Settings },
];

export function WorkspaceSidebar({
  activeNav,
  onSelectNav,
  hasActiveRun,
  profile,
  onOpenSettingsTab,
  onLogout,
  onGoLanding,
  mobileOpen,
  onCloseMobile,
}) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const displayName = profile?.name || t("profile");
  const displayEmail = profile?.email || "";
  const initials = getInitials(displayName);

  const handleNavClick = (id) => {
    onSelectNav(id);
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] transition-transform duration-200 lg:visible lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-4">
          <button
            type="button"
            onClick={onGoLanding}
            title={t("returnToLandingPage")}
            className="text-left transition hover:opacity-85"
          >
            <EnvixLogo size="md" showTag />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t("close")}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="overflow-y-auto flex-1 space-y-1.5 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;

            if (item.isPrimaryCta) {
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? "page" : undefined}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-[var(--accent-lime)] text-[var(--accent-lime-text)] shadow-sm"
                      : "border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)] hover:bg-[var(--accent-lime)] hover:text-[var(--accent-lime-text)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t(item.label)}</span>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                aria-current={isActive ? "page" : undefined}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium transition ${
                  isActive
                    ? "border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? "text-[var(--accent-lime)]" : ""
                    }`}
                  />
                  <span>{t(item.label)}</span>
                </span>
                {item.id === "runs" && hasActiveRun && (
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-lime)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom-left Profile Menu */}
        <div className="relative border-t border-[var(--border-subtle)] p-3">
          {profileMenuOpen && (
            <div className="absolute bottom-16 left-3 right-3 z-50 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenSettingsTab("account");
                  onCloseMobile?.();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <User className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                {t("profile")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenSettingsTab("appearance");
                  onCloseMobile?.();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {t("settings")}
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("logout")}
              </button>
            </div>
          )}

          <button
            type="button"
            aria-expanded={profileMenuOpen}
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-left transition hover:bg-[var(--bg-hover)]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-lime)] font-mono text-xs font-bold text-[var(--accent-lime-text)]">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {displayName}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {displayEmail}
                </div>
              </div>
            </div>
            <ChevronUp
              className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition ${
                profileMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </aside>
    </>
  );
}
