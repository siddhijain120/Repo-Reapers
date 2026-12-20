import { t, LanguageSwitcher, localLabel } from "../i18n";
import { VoiceSetting } from "./ReadAloud";
import { useState } from "react";
import { Bell, Check, Moon, Palette, Sliders, Sun, User } from "lucide-react";
import { API_BASE_URL } from "../api/client";

const SUB_TABS = [
  { id: "account", label: "account", icon: User },
  { id: "appearance", label: "appearance", icon: Palette },
  { id: "notifications", label: "notifications", icon: Bell },
  { id: "preferences", label: "preferences", icon: Sliders },
];

export function SettingsScreen({
  activeSubTab,
  onChangeSubTab,
  theme,
  onSetTheme,
  profile,
  onSaveProfile,
  preferences,
  onSavePreferences,
  onClearHistory,
}) {
  const [name, setName] = useState(profile?.name || "");
  const [email, setEmail] = useState(profile?.email || "");
  const [savedBanner, setSavedBanner] = useState("");

  const showSaved = (msg) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(""), 2000);
  };

  const handleSaveAccount = (e) => {
    e.preventDefault();
    onSaveProfile({
      name: name.trim() || "",
      email: email.trim() || "",
      team: "Repo Reapers",
    });
    showSaved(t("localProfileSaved"));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="border-b border-[var(--border-subtle)] pb-4">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
            {t("settings")}
          </span>
          <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)]">
            {t("workspaceConfiguration")}
          </h2>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <LanguageSwitcher />
          <VoiceSetting />
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-4">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                aria-pressed={active}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--accent-lime)] text-[var(--accent-lime-text)]"
                    : "border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(tab.label)}
              </button>
            );
          })}
        </div>

        {savedBanner && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-lime)]">
            <Check className="h-3.5 w-3.5" />
            <span role="status">{localLabel(savedBanner)}</span>
          </div>
        )}

        {/* Account Sub-tab */}
        {activeSubTab === "account" && (
          <form onSubmit={handleSaveAccount} className="mt-5 max-w-md space-y-4 text-xs">
            <div>
              <label htmlFor="pref-1" className="mb-1.5 block font-medium text-[var(--text-secondary)]">
                {t("displayName")}
              </label>
              <input id="pref-1"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pref-2" className="mb-1.5 block font-medium text-[var(--text-secondary)]">
                {t("email")}
              </label>
              <input id="pref-2"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent-lime)] px-4 py-2.5 font-semibold text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)]"
            >
              {t("saveProfile")}
            </button>
          </form>
        )}

        {/* Appearance Sub-tab (Sunlight / Sundown Toggle) */}
        {activeSubTab === "appearance" && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onSetTheme("dark");
                showSaved(t("switchedToSundownDarkTheme"));
              }}
              className={`rounded-2xl border p-5 text-left transition ${
                theme === "dark"
                  ? "border-[var(--accent-lime)] bg-[var(--accent-lime-soft)]"
                  : "border-[var(--border-default)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <Moon className="h-5 w-5 text-[var(--accent-lime)]" />
                {theme === "dark" && (
                  <span className="rounded-full bg-[var(--accent-lime)] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-lime-text)]">
                    {t("active")}
                  </span>
                )}
              </div>
              <div className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                {t("sundownGraphiteLime")}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t("deepGraphiteCanvas0d100cWithSignature")}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onSetTheme("light");
                showSaved(t("switchedToSunlightLightTheme"));
              }}
              className={`rounded-2xl border p-5 text-left transition ${
                theme === "light"
                  ? "border-[var(--accent-lime)] bg-[var(--accent-lime-soft)]"
                  : "border-[var(--border-default)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <Sun className="h-5 w-5 text-[var(--accent-amber)]" />
                {theme === "light" && (
                  <span className="rounded-full bg-[var(--accent-lime)] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-lime-text)]">
                    {t("active")}
                  </span>
                )}
              </div>
              <div className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                {t("sunlightCleanLight")}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t("brightDaytimeSurfacesWithHighContrast")}
              </p>
            </button>
          </div>
        )}

        {/* Notifications Sub-tab */}
        {activeSubTab === "notifications" && (
          <div className="mt-5 space-y-3 text-xs">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {t("autoAdvanceAfterAnalysisCompletes")}
                </div>
                <div className="mt-0.5 text-[var(--text-muted)]">
                  {t("automaticallyOpenTheDiagnosisViewWhen")}
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(preferences.autoAdvance)}
                onChange={(e) => {
                  onSavePreferences({
                    ...preferences,
                    autoAdvance: e.target.checked,
                  });
                  showSaved(t("notificationPreferenceUpdated"));
                }}
                className="h-4 w-4 accent-[var(--accent-lime)]"
              />
            </label>

          </div>
        )}

        {/* Preferences Sub-tab */}
        {activeSubTab === "preferences" && (
          <div className="mt-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pref-3" className="mb-1.5 block font-medium text-[var(--text-secondary)]">
                  {t("defaultPythonVersion")}
                </label>
                <select id="pref-3"
                  value={preferences.defaultPythonVersion}
                  onChange={(e) => {
                    onSavePreferences({
                      ...preferences,
                      defaultPythonVersion: e.target.value,
                    });
                    showSaved(t("preferencesSaved"));
                  }}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                >
                  <option value="">{t("autoDetect311")}</option>
                  <option value="3.9">3.9</option>
                  <option value="3.10">3.10</option>
                  <option value="3.11">3.11</option>
                  <option value="3.12">3.12</option>
                  <option value="3.13">3.13</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-4" className="mb-1.5 block font-medium text-[var(--text-secondary)]">
                  {t("defaultNodeVersion")}
                </label>
                <select id="pref-4"
                  value={preferences.defaultNodeVersion}
                  onChange={(e) => {
                    onSavePreferences({
                      ...preferences,
                      defaultNodeVersion: e.target.value,
                    });
                    showSaved(t("preferencesSaved"));
                  }}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                >
                  <option value="auto">{t("autoDetect")}</option>
                  <option value="18">18 LTS</option>
                  <option value="20">20 LTS</option>
                  <option value="22">22</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-5" className="mb-1.5 block font-medium text-[var(--text-secondary)]">
                  {t("defaultTimeoutSeconds")}
                </label>
                <input id="pref-5"
                  type="number"
                  min={5}
                  max={120}
                  value={preferences.defaultTimeout}
                  onChange={(e) => {
                    onSavePreferences({
                      ...preferences,
                      defaultTimeout: Number(e.target.value) || 30,
                    });
                    showSaved(t("preferencesSaved"));
                  }}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4">
              <div className="font-semibold text-[var(--text-primary)]">
                {t("connectedAPIBaseURL")}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--accent-lime)]">
                {API_BASE_URL}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClearHistory();
                showSaved(t("localRunHistoryCleared"));
              }}
              className="rounded-xl border border-[var(--accent-red-border)] bg-[var(--accent-red-soft)] px-4 py-2 font-semibold text-[var(--accent-red)] hover:opacity-90"
            >
              {t("clearLocalRunHistory")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
