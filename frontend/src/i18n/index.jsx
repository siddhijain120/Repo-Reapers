import { useSyncExternalStore } from "react";
import en from "./en.json";
import te from "./te.json";
import hi from "./hi.json";
import { stopSpeech } from "../utils/speech";

const catalogs = { en, te, hi };
const languages = { en: "English", te: "తెలుగు", hi: "हिन्दी" };
const listeners = new Set();
export function readSetting(key) {
  try { return localStorage.getItem("envix." + key); } catch { return null; }
}
export function saveSetting(key, value) {
  try { localStorage.setItem("envix." + key, value); } catch { /* Private browsing */ }
}
const saved = readSetting("language");
let language = Object.hasOwn(catalogs, saved) ? saved : "en";
export const getLanguage = () => language;

function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, getLanguage);
}

export function t(key, ...args) {
  if (!Object.hasOwn(en, key)) return key;
  let index = 0;
  return (catalogs[language][key] ?? en[key]).replace(/\{\}/g, () => args[index++] ?? "");
}

// Map server status codes and previously saved labels without modifying the data.
const labels = new Map(Object.values(catalogs).flatMap(catalog =>
  Object.entries(catalog).map(([key, value]) => [value.toLowerCase(), key])
));
export function localLabel(value) {
  const key = labels.get(String(value).toLowerCase().replaceAll("_", " "));
  return key ? t(key) : value;
}

function applyLanguage(code) {
  language = code;
  document.documentElement.lang = code;
  document.title = "Envix — " + t("aiPoweredEnvironmentRecoveryPlatform");
}
applyLanguage(language);

export function LanguageSwitcher() {
  const current = useLanguage();
  return (
    <div role="group" aria-label={t("language")} className="language-picker">
      {Object.entries(languages).map(([code, name]) => (
        <button key={code} type="button" lang={code} aria-pressed={current === code}
          onClick={() => {
            if (current === code) return;
            stopSpeech();
            applyLanguage(code);
            saveSetting("language", code);
            listeners.forEach(notify => notify());
          }}>{name}</button>
      ))}
    </div>
  );
}
