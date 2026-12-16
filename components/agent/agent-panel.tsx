// Look of the Inventory Agent conversation: header, messages, the data each answer used, and the input.
// Presentational only; step 9 wires it to the agent (Claude with read-only tools). Full screen on phones,
// a side panel on desktop.
import type { ReactNode } from "react";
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
}: {
  messages: AgentMessage[];
  /** Status line while the agent works, e.g. "Checking stock and forecasts…". */
  thinking?: string;
  suggestions?: string[];
  /** Render in the page flow (design page) instead of as an overlay. */
  embedded?: boolean;
}) {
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
        <span className="flex size-10 items-center justify-center rounded-full bg-canvas">
          <AgentIcon className="size-7" />
        </span>
        <div className="flex flex-1 flex-col">
          <h2 className="font-semibold">Inventory Agent</h2>
          <p className="text-xs text-muted">Answers from your data. Numbers come from code.</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-steel-soft hover:text-steel"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <ol className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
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
          <div className="flex gap-2 overflow-x-auto pb-1">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="shrink-0 rounded-full bg-steel px-3 py-1.5 text-xs font-medium text-white hover:bg-steel-strong"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <form className="flex items-end gap-2">
          <label htmlFor="agent-question" className="sr-only">
            Ask a question about your inventory
          </label>
          <textarea
            id="agent-question"
            rows={1}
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
