import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { t, useLanguage, readSetting, saveSetting, localLabel } from "../i18n";
import { speak, stopSpeech } from "../utils/speech";

export function VoiceSetting() {
  const [auto, setAuto] = useState(() => readSetting("autoRead") === "true");
  return <label htmlFor="auto-read" className="flex items-center gap-3 text-sm">
    <input id="auto-read" type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--accent-lime)]"
      checked={auto} onChange={event => {
        saveSetting("autoRead", String(event.target.checked));
        setAuto(event.target.checked);
        if (!event.target.checked) stopSpeech();
      }} />
    {t("auto")}
  </label>;
}

export function ReadAloud({ text, auto = false }) {
  const language = useLanguage();
  const [state, setState] = useState("");
  const owner = useRef(null);
  const playing = state === "playing";
  const Icon = playing ? Square : Volume2;
  useEffect(() => {
    setState("");
    if (auto && text && readSetting("autoRead") === "true") {
      speak(owner, text, language, setState);
    }
    return () => stopSpeech(owner);
  }, [language, text, auto]);
  if (!text) return null;
  return <span className="my-1 inline-flex flex-wrap items-center gap-2">
    <button type="button" className="voice-button" onClick={() =>
      playing ? stopSpeech(owner) : speak(owner, text, language, setState)}>
      <Icon aria-hidden="true" size={15} />{t(playing ? "stop" : "listen")}
    </button>
    <span role="status" className="text-xs text-[var(--text-secondary)]">
      {!playing && state && t(state)}
    </span>
  </span>;
}

export function AlertMessage({ message }) {
  const lang = useLanguage();
  const translated = /^(Failed to fetch|NetworkError|Load failed)/i.test(message) ? t("network") : localLabel(message);
  const raw = lang !== "en" && translated === message && /^[\x00-\x7F]+$/.test(message);
  const label = raw ? t("alert") : translated;
  return <span className="block">
    <span role="alert" className="block">{label}</span>
    {raw && <span className="block text-[var(--text-secondary)]">{t("errorDetails")}: {message}</span>}
    <ReadAloud auto text={label} />
  </span>;
}
