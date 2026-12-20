const locales = { en: ["en-IN", "en-US"], te: ["te-IN"], hi: ["hi-IN"] };
let active;

export function stopSpeech(owner) {
  if (!active || (owner && owner !== active.owner)) return;
  const previous = active;
  active = null;
  clearTimeout(previous.timer);
  previous.cleanup?.();
  try { window.speechSynthesis.cancel(); } catch { /* Engine already closed */ }
  previous.update("");
}

export function speak(owner, text, language, update) {
  stopSpeech();
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return update("noSpeech");
  const session = { owner, update };
  active = session;
  update("playing");

  function finish(error = "") {
    if (active !== session) return;
    stopSpeech(owner);
    if (error) update(error);
  }

  function start(wait = false) {
    if (active !== session) return;
    try {
      const voices = synth.getVoices();
      if (!voices.length && wait) {
        const retry = () => start();
        synth.addEventListener("voiceschanged", retry, { once: true });
        session.cleanup = () => synth.removeEventListener("voiceschanged", retry);
        session.timer = setTimeout(retry, 1400);
        return;
      }
      clearTimeout(session.timer);
      session.cleanup?.();
      const preferred = locales[language];
      const tag = voice => voice.lang.replace("_", "-").toLowerCase();
      const voice = preferred.map(code => voices.find(v => tag(v) === code.toLowerCase())).find(Boolean)
        || voices.find(v => tag(v).split("-")[0] === language);
      if (!voice) return finish("noVoice");

      // Keep utterances short enough for mobile speech engines.
      const chunks = text.trim().match(/.{1,170}(?:\s+|$)|\S+/gs) || [];
      function next() {
        if (active !== session) return;
        if (!chunks.length) return finish();
        try {
          const message = new SpeechSynthesisUtterance(chunks.shift());
          message.lang = voice.lang;
          message.voice = voice;
          message.onend = next;
          message.onerror = () => finish("speechError");
          session.message = message;
          synth.speak(message);
        } catch { finish("speechError"); }
      }
      next();
    } catch { finish("speechError"); }
  }
  start(true);
}
