import type { ReactNode } from "react";

/** Small uppercase mono label above titles and numbers ("USD AT RISK"). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="font-mono text-xs font-medium tracking-[0.12em] text-muted uppercase">{children}</span>;
}
