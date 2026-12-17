// "Ask" button that opens the Inventory Agent. Floats bottom-right on every ops screen,
// above the mobile tab bar. Short label by default; on desktop it expands to the full name on hover or focus.
import type { ComponentProps } from "react";
import { AgentIcon } from "@/components/brand/logos";
import { cn } from "@/lib/cn";

export function AskButton({
  floating = true,
  className,
  ...props
}: ComponentProps<"button"> & { floating?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Ask the Inventory Agent"
      className={cn(
        "group inline-flex min-h-12 items-center gap-2 rounded-full bg-ink pr-5 pl-3 text-base font-semibold text-white shadow-lg transition-colors hover:bg-steel",
        floating && "fixed right-4 bottom-24 z-40 sm:right-6 sm:bottom-6",
        className,
      )}
      {...props}
    >
      <span className="flex size-8 items-center justify-center rounded-full bg-white text-ink">
        <AgentIcon className="size-6" />
      </span>
      <span className="whitespace-nowrap">
        Ask
        <span
          aria-hidden="true"
          className="inline-block max-w-0 overflow-hidden align-bottom transition-[max-width] duration-300 ease-out sm:group-hover:max-w-56 sm:group-focus-visible:max-w-56"
        >
          &nbsp;the Inventory Agent
        </span>
      </span>
    </button>
  );
}
