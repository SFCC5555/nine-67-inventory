"use client";
// The Ask button + Inventory Agent panel on every ops screen. Sends the question with the current screen (product
// SKU when on a product page), reads the streamed answer line by line, and lists the tools ("Data used") it called.
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AgentPanel, type AgentMessage } from "./agent-panel";
import { AnswerText } from "./answer-text";
import { AskButton } from "./ask-button";

type Turn = { question: string; answer: string; tools: string[]; failed?: boolean };
type ServerEvent =
  | { type: "tool"; label: string; ok: boolean }
  | { type: "text"; delta: string }
  | { type: "done"; status: "answered" | "refused" }
  | { type: "error"; message: string };

// Suggestions follow the screen; the ROI question is on every general list because it's the business case.
const GENERAL = [
  "What needs attention first?",
  "How much is this app worth to us (ROI)?",
  "What runs out in the next 2 weeks?",
  "Which suppliers are late?",
  "Where is cash tied up?",
  "How does this app work?",
];
const ON_PRODUCT = ["Should I reorder this product?", "Why this supplier?", "When does it run out?", "What does days of cover mean?"];
const ON_PRODUCTS = ["Which products have too much stock?", "Which best-sellers run out soonest?", "What do the statuses mean?", "How much is this app worth to us (ROI)?"];
const ON_SUPPLIERS = ["Which supplier is least reliable?", "Which late orders put sales at risk?", "Who is slower than they quote?", "How is on time measured?"];
const ON_SUPPLIER = ["Is this supplier reliable?", "Which of its orders are late?", "What would a delay here cost us?", "Which products could switch supplier?"];
const ON_ANALYTICS = [
  "How much is this app worth to us (ROI)?",
  "How sure is this ROI?",
  "What does preventable mean?",
  "Which stock-outs cost the most last year?",
];

function suggestionsFor(path: string) {
  const ctx = pageContext(path);
  if (ctx.sku) return ON_PRODUCT;
  if (ctx.supplier) return ON_SUPPLIER;
  if (path === "/ops/suppliers") return ON_SUPPLIERS;
  if (path === "/ops/products") return ON_PRODUCTS;
  if (path.startsWith("/ops/analytics")) return ON_ANALYTICS;
  return GENERAL;
}

function pageContext(path: string) {
  const sku = path.match(/^\/ops\/products\/([^/]+)$/)?.[1];
  const supplier = path.match(/^\/ops\/suppliers\/([^/]+)$/)?.[1];
  return {
    path,
    sku: sku ? decodeURIComponent(sku).toUpperCase() : undefined,
    supplier: supplier ? decodeURIComponent(supplier).toUpperCase() : undefined,
  };
}

export function AgentChat() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [thinking, setThinking] = useState<string | undefined>();
  const abort = useRef<AbortController | null>(null);

  // Escape closes the panel; leaving the page cancels an answer in progress.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => () => abort.current?.abort(), []);

  // A link in an answer opens that screen; on a phone the panel covers it, so close the panel (the chat is kept).
  const onNavigate = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setOpen(false);
  };

  const update = (fn: (t: Turn) => Turn) => setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);

  async function ask(question: string) {
    const history = turns
      .filter((t) => !t.failed && t.answer)
      .slice(-4)
      .map((t) => ({ question: t.question, answer: t.answer.slice(0, 4000) }));
    setTurns((all) => [...all, { question, answer: "", tools: [] }]);
    setThinking("Reading your data…");
    abort.current = new AbortController();

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, page: pageContext(path), history }),
        signal: abort.current.signal,
      });
      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({ error: "Something went wrong. Try again." }));
        update((t) => ({ ...t, answer: error, failed: true }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) handle(JSON.parse(line) as ServerEvent);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") update((t) => ({ ...t, answer: "Connection lost. Try again.", failed: true }));
    } finally {
      setThinking(undefined);
    }
  }

  function handle(event: ServerEvent) {
    switch (event.type) {
      case "tool":
        setThinking("Checking the numbers…");
        update((t) => ({ ...t, tools: [...t.tools, event.ok ? event.label : `${event.label} (failed)`] }));
        break;
      case "text":
        setThinking(undefined);
        update((t) => ({ ...t, answer: t.answer + event.delta }));
        break;
      case "done":
        if (event.status === "refused") update((t) => ({ ...t, answer: "I can't help with that one.", failed: true }));
        break;
      case "error":
        update((t) => ({ ...t, answer: event.message, failed: true }));
        break;
    }
  }

  const messages: AgentMessage[] = turns.flatMap((t): AgentMessage[] => [
    { role: "user", text: t.question },
    ...(t.answer
      ? [
          {
            role: "agent" as const,
            text: t.failed ? <p className="text-stockout">{t.answer}</p> : <AnswerText text={t.answer} onNavigate={onNavigate} />,
            dataUsed: t.tools.map((label) => ({ label, detail: "Read-only, computed by the app's tested logic" })),
          },
        ]
      : []),
  ]);

  return (
    <>
      {!open && <AskButton onClick={() => setOpen(true)} />}
      {open && (
        <AgentPanel
          messages={messages}
          thinking={thinking}
          suggestions={suggestionsFor(path).filter((q) => !turns.some((t) => t.question === q))}
          onClose={() => setOpen(false)}
          onAsk={ask}
        />
      )}
    </>
  );
}
