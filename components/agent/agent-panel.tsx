"use client";
// Look of the Inventory Agent conversation: header, messages, the data each answer used, and the input.
// Presentational: agent-chat.tsx owns the state and passes the handlers (the design page renders it without them).
// Full screen on phones, a side panel on desktop.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { AgentIcon } from "@/components/brand/logos";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";

export type DataUsed = { label: string; detail: string };

export type AgentMessage =
  | { role: "user"; text: string }
  | { role: "agent"; text: ReactNode; dataUsed?: DataUsed[] };

export function AgentPanel({
  messages,
  thinking,
  suggestions = [],
  embedded = false,
  onClose,
  onAsk,
}: {
  messages: AgentMessage[];
  /** Status line while the agent works, e.g. "Checking stock and forecasts…". */
  thinking?: string;
  suggestions?: string[];
  /** Render in the page flow (design page) instead of as an overlay. */
  embedded?: boolean;
  onClose?: () => void;
  onAsk?: (question: string) => void;
}) {
  const iconRef = useRef<HTMLSpanElement>(null);
  const look = useEyesFollow(iconRef, !embedded && !thinking);

  // Keep the latest message in view while the answer streams in.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!embedded) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, thinking, embedded]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("question") as HTMLTextAreaElement;
    const question = field.value.trim();
    if (!question || thinking) return;
    onAsk?.(question);
    field.value = "";
  }
  // Enter sends, Shift+Enter adds a line.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <section
      aria-label="Inventory Agent"
      className={cn(
        "flex flex-col bg-surface",
        embedded
          ? "h-[36rem] overflow-hidden rounded-xl border border-line"
          : "fixed inset-0 z-50 sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[26rem] sm:border-l sm:border-line sm:shadow-2xl",
      )}
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span ref={iconRef} className="shrink-0">
          <AgentIcon className="size-10" reading={Boolean(thinking)} look={look} />
        </span>
        <div className="flex flex-1 flex-col">
          <h2 className="font-semibold">Inventory Agent</h2>
          <p className="text-xs text-muted">Answers from your data. Numbers come from code.</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-steel-soft hover:text-steel"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <ol ref={listRef} className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        {messages.length === 0 && !thinking && (
          <li className="flex flex-col gap-2 text-sm text-muted">
            <p className="font-medium text-ink">Ask about your stock, sales, orders or suppliers.</p>
            <p>
              I read the same numbers you see on screen and show which data I used. I can also explain how the app
              works and what each figure means.
            </p>
          </li>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <li key={i} className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-steel px-4 py-2.5 text-sm text-white">
              {m.text}
            </li>
          ) : (
            <li key={i} className="flex max-w-[92%] flex-col gap-2 self-start">
              <div className="rounded-2xl rounded-bl-md border border-line px-4 py-3 text-sm leading-relaxed">{m.text}</div>
              {m.dataUsed && m.dataUsed.length > 0 && (
                <details className="group rounded-lg border border-line px-3 py-2 text-xs">
                  <summary className="font-medium text-steel">Data used ({m.dataUsed.length})</summary>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {m.dataUsed.map((d) => (
                      <li key={d.label} className="flex flex-col">
                        <span className="font-mono font-medium">{d.label}</span>
                        <span className="text-muted">{d.detail}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ),
        )}
        {thinking && (
          <li className="flex items-center gap-2 self-start text-sm text-muted">
            <Spinner size="sm" label={thinking} className="text-steel" />
            {thinking}
          </li>
        )}
      </ol>

      <div className="flex flex-col gap-2 border-t border-line p-3">
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={Boolean(thinking)}
                onClick={() => onAsk?.(s)}
                className="rounded-full bg-steel px-3 py-1.5 text-xs font-medium text-white hover:bg-steel-strong disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <form className="flex items-end gap-2" onSubmit={submit}>
          <label htmlFor="agent-question" className="sr-only">
            Ask a question about your inventory
          </label>
          <textarea
            id="agent-question"
            name="question"
            rows={1}
            maxLength={500}
            autoFocus={!embedded}
            onKeyDown={onKeyDown}
            placeholder="Ask about stock, suppliers, orders…"
            className="min-h-11 flex-1 resize-none rounded-lg border border-line px-3 py-2.5 text-sm placeholder:text-muted focus:border-steel focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={Boolean(thinking)}
            className="flex size-11 items-center justify-center rounded-lg bg-steel text-white hover:bg-steel-strong disabled:opacity-50"
          >
            {/* Always the send icon; the "thinking" line in the conversation shows progress. */}
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
      </div>
    </section>
  );
}

/** Range of the pupils inside the lenses, in the icon's SVG units. */
const EYE = { x: 40, y: 26 };
const NEAR_PX = 200;

/**
 * When the cursor comes within NEAR_PX of the icon (desktop mouse only), returns where the pupils should look;
 * null when it's far, so the glasses are empty again. Off with "reduce motion" and while the agent is reading.
 */
function useEyesFollow(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  const [look, setLook] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!enabled || !fine || calm) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const dx = e.clientX - (box.left + box.width / 2);
        const dy = e.clientY - (box.top + box.height / 2);
        const dist = Math.hypot(dx, dy);
        if (dist > NEAR_PX) return setLook(null);
        // Full turn once the cursor is past the icon's edge; softer right over it.
        const pull = Math.min(1, dist / 24) / (dist || 1);
        setLook({ x: dx * pull * EYE.x, y: dy * pull * EYE.y });
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      setLook(null); // start centered next time (e.g. after reading)
    };
  }, [enabled, ref]);
  return enabled ? look : null;
}
