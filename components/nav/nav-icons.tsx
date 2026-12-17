// Flat line icons for the main navigation (24px grid, 1.75 stroke, currentColor).
import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-6 shrink-0"
    >
      {children}
    </svg>
  );
}

export const TodayIcon = () => (
  <Icon>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <path d="M9 14.5l2 2 4-4" />
  </Icon>
);

export const ProductsIcon = () => (
  <Icon>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </Icon>
);

export const SuppliersIcon = () => (
  <Icon>
    <path d="M3 6.5h11v10H3z" />
    <path d="M14 10h3.5l3 3.5v3H14" />
    <circle cx="7" cy="18" r="1.75" />
    <circle cx="17" cy="18" r="1.75" />
  </Icon>
);

export const AnalyticsIcon = () => (
  <Icon>
    <path d="M4 20h16" />
    <path d="M7 16v-4M12 16V7M17 16v-6" />
  </Icon>
);

export const ToolsIcon = () => (
  <Icon>
    <path d="M14.5 6.5a4 4 0 0 0-5.4 5.1L4 16.7 7.3 20l5.1-5.1a4 4 0 0 0 5.1-5.4l-2.4 2.4-2.6-.6-.6-2.6z" />
  </Icon>
);

// Tools hub cards.
export const DataSourcesIcon = () => (
  <Icon>
    <path d="M14 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V9z" />
    <path d="M14 3.5V9h5.5" />
    <path d="M12 17.5v-6M9.5 14l2.5-2.5 2.5 2.5" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Icon>
);

export const DesignSystemIcon = () => (
  <Icon>
    {/* Paint palette with a thumb hole and color dots */}
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.9 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1 .8-1.8 1.8-1.8h2.1a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z" />
    <circle cx="7.5" cy="11" r="1.1" />
    <circle cx="10" cy="7.3" r="1.1" />
    <circle cx="14.6" cy="7.6" r="1.1" />
  </Icon>
);

export const ActivityIcon = () => (
  <Icon>
    {/* Clock with a history arrow */}
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4.5v3.5h3.5" />
    <path d="M12 8v4l2.5 2.5" />
  </Icon>
);

export const StoreIcon = () => (
  <Icon>
    {/* Shopping bag */}
    <path d="M5 8h14l-1 12H6z" />
    <path d="M9 10V7a3 3 0 0 1 6 0v3" />
  </Icon>
);
