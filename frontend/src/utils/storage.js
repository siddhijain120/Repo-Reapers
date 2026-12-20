const THEME_KEY = "envix-theme";
const PROFILE_KEY = "envix-profile";
const HISTORY_KEY = "envix-run-history";
const PREFS_KEY = "envix-preferences";

export const DEFAULT_PREFERENCES = {
  defaultPythonVersion: "",
  defaultNodeVersion: "20",
  defaultTimeout: 30,
  toastAlerts: true,
  autoAdvance: true,
};

export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "dark";
  } catch {
    return "dark";
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  try {
    if (!profile) {
      localStorage.removeItem(PROFILE_KEY);
      return;
    }
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

function getHistoryKey(username = "guest") {
  const clean = String(username || "guest").trim().toLowerCase() || "guest";
  return `${HISTORY_KEY}:${clean}`;
}

export function loadRunHistory(username = "guest") {
  try {
    const raw = localStorage.getItem(getHistoryKey(username));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRunHistory(entries, username = "guest") {
  try {
    localStorage.setItem(
      getHistoryKey(username),
      JSON.stringify(entries.slice(0, 50))
    );
  } catch {
    // Ignore storage errors
  }
}

export function upsertRunHistory(entry, username = "guest") {
  if (!entry || !entry.runId) return loadRunHistory(username);
  const current = loadRunHistory(username);
  const existingIdx = current.findIndex((item) => item.runId === entry.runId);
  let next;
  if (existingIdx >= 0) {
    next = [...current];
    next[existingIdx] = { ...next[existingIdx], ...entry };
  } else {
    next = [entry, ...current];
  }
  saveRunHistory(next, username);
  return next;
}

export function clearRunHistory(username = "guest") {
  try {
    localStorage.removeItem(getHistoryKey(username));
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function loadPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "RR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
