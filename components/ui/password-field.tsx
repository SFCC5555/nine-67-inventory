"use client";
// Password input with an eye button to show or hide what was typed (helps on phones, where typos are common).
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function PasswordField({ label, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={cn("flex flex-col gap-1.5 text-sm font-medium", className)}>
      <label htmlFor={props.id ?? props.name}>{label}</label>
      <div className="relative">
        <input
          id={props.id ?? props.name}
          type={visible ? "text" : "password"}
          className="min-h-11 w-full rounded-lg border border-line bg-surface pr-12 pl-3 text-base font-normal text-ink transition-colors hover:border-steel focus:border-steel"
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-steel"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
    </div>
  );
}
