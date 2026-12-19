import { useState } from "react";
import { Loader2, MessageSquare, Send, Sparkles, X } from "lucide-react";
import { chatAboutRun } from "../api/client";

export function AskEnvixChat({
  analysis,
  prepareResult,
  executeResult,
  diagnosisResult,
  recoveryAttempts,
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([]);

  if (!analysis?.run_id) return null;

  const repoName = analysis.repo_name || "this project";
  const syncedParts = [
    "scan",
    prepareResult ? "install logs" : null,
    executeResult ? "run output" : null,
    diagnosisResult ? "AI diagnosis" : null,
    recoveryAttempts?.length ? `${recoveryAttempts.length} retry` : null,
  ].filter(Boolean);
  const quickQuestions = [
    `What does ${repoName} actually do?`,
    "Why did it fail and how does the fix help?",
    "How do I run this on my own computer?",
  ];

  const sendQuestion = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextHistory = [...messages, { role: "user", content: trimmed }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await chatAboutRun({
        runId: analysis.run_id,
        question: trimmed,
        history: nextHistory.slice(-6),
      });
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: res.answer || "I couldn't generate an answer right now.",
        },
      ]);
    } catch (err) {
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? `Sorry, I ran into an issue: ${err.message}`
              : "Sorry, I couldn't reach the AI assistant right now.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-5 right-5 z-30">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-lime)] px-4 py-3 text-xs font-bold text-[var(--accent-lime-text)] shadow-lg transition hover:bg-[var(--accent-lime-hover)]"
        >
          <MessageSquare className="h-4 w-4" />
          Ask Envix AI
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-30 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent-lime)]" />
          <div>
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Ask Envix AI
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Synced: {syncedParts.join(" • ")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="Close Ask Envix chat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-72 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {messages.length === 0 ? (
          <div className="space-y-2.5">
            <p className="text-[var(--text-secondary)]">
              Not sure what this repository does or how to run it? Pick a quick
              question or type your own:
            </p>
            <div className="flex flex-col gap-1.5">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-left text-[11px] text-[var(--text-primary)] transition hover:border-[var(--accent-lime-border)] hover:bg-[var(--bg-hover)]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-3 py-2 leading-relaxed ${
                msg.role === "user"
                  ? "ml-6 bg-[var(--accent-lime)] text-[var(--accent-lime-text)] font-medium"
                  : "mr-4 border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] whitespace-pre-wrap"
              }`}
            >
              {msg.content}
            </div>
          ))
        )}
        {sending && (
          <div className="mr-4 inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-lime)]" />
            Thinking...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this project..."
          disabled={sending}
          className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-lime)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-lime)] text-[var(--accent-lime-text)] hover:bg-[var(--accent-lime-hover)] disabled:opacity-50"
          aria-label="Send question"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
