import type { Metadata, Viewport } from "next";
import { Bowlby_One, IBM_Plex_Mono, Inter } from "next/font/google";
import "./globals.css";

// Body text, tables and numbers.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

// Logo, page titles and the big headline only.
const bowlby = Bowlby_One({ variable: "--font-bowlby", subsets: ["latin"], weight: "400" });

// Small uppercase eyebrow labels.
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: { default: "9-inventory", template: "%s · 9-inventory" },
  description: "Inventory intelligence for 9-company: priorities, reorder recommendations and answers from the data.",
};

export const viewport: Viewport = {
  themeColor: "#f4f6f8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${bowlby.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
