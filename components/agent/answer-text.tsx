"use client";
// Renders the agent's plain-text answer: paragraphs, "- " lists, **bold** and [links](/ops/...). Builds React
// elements (never raw HTML), so model output can't inject markup. Only links to the app's own ops screens become
// links; anything else stays plain text, so the model can't send the user to an outside site.
import Link from "next/link";
import type { ReactNode } from "react";
import { isAppPath } from "@/lib/agent/links";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

function links(text: string, onNavigate?: () => void): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    out.push(text.slice(last, m.index));
    const [whole, label, href] = m;
    out.push(
      isAppPath(href) ? (
        <Link key={m.index} href={href} onClick={onNavigate} className="font-medium text-steel underline underline-offset-2 hover:text-steel-strong">
          {label}
        </Link>
      ) : (
        // Not an app screen: keep only the label.
        label || whole
      ),
    );
    last = m.index + whole.length;
  }
  out.push(text.slice(last));
  return out;
}

function inline(text: string, onNavigate?: () => void): ReactNode[] {
  // Odd parts sit between ** pairs.
  return text.split("**").map((part, i) => (i % 2 === 1 ? <strong key={i}>{links(part, onNavigate)}</strong> : <span key={i}>{links(part, onNavigate)}</span>));
}

export function AnswerText({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={`l${blocks.length}`} className="flex list-disc flex-col gap-1 pl-5">
          {list.map((item, i) => (
            <li key={i}>{inline(item, onNavigate)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^[-*•]\s+/.test(line)) {
      list.push(line.replace(/^[-*•]\s+/, ""));
      continue;
    }
    flush();
    if (line) blocks.push(<p key={`p${blocks.length}`}>{inline(line, onNavigate)}</p>);
  }
  flush();
  return <div className="flex flex-col gap-2">{blocks}</div>;
}
