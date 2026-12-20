import { useEffect, useRef, useState } from "react";
import { FolderInput, ShieldCheck, FileCheck2, MessagesSquare, FileDown } from "lucide-react";
import { LanguageSwitcher, t } from "../i18n";
import { ReadAloud } from "./ReadAloud";

const steps = [
  ["newAnalysis", FolderInput],
  ["2TestDiagnose", ShieldCheck],
  ["3ReviewFix", FileCheck2],
  ["askEnvixAI", MessagesSquare],
  ["completeRecoverySetupReport", FileDown],
];

export function OnboardingTour({ onClose }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef(null);
  const [title, Icon] = steps[index];
  const description = t("guide" + (index + 1));
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} className="guide" aria-labelledby="guide-title"
      aria-describedby="guide-body" onCancel={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LanguageSwitcher />
        <button type="button" onClick={onClose} className="text-sm underline">{t("skip")}</button>
      </div>
      <div className="my-5 flex gap-1" aria-hidden="true">
        {steps.map(([name], i) => <span key={name} className="h-1 flex-1 rounded"
          style={{ background: i <= index ? "var(--accent-lime)" : "var(--border-default)" }} />)}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-lime)]">
          <Icon aria-hidden="true" size={20}/>{t("tour")} · {t("step", index + 1)}
        </div>
        <h2 id="guide-title" className="mt-3 text-xl font-bold">{t(title)}</h2>
        <p id="guide-body" className="my-3 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      </div>
      <ReadAloud text={t(title) + ". " + description} />
      <div className="mt-5 flex items-center justify-between gap-2">
        <button type="button" disabled={!index} onClick={() => setIndex(index - 1)}
          className="rounded-lg px-3 py-2 text-sm disabled:opacity-50">{t("back")}</button>
        <button type="button" onClick={() => index === steps.length - 1 ? onClose() : setIndex(index + 1)}
          className="rounded-lg bg-[var(--accent-lime)] px-5 py-2 text-sm font-semibold text-[var(--accent-lime-text)]">
          {t(index === steps.length - 1 ? "finish" : "next")}
        </button>
      </div>
    </dialog>
  );
}
