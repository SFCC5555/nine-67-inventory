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

const description =
  "Inventory intelligence for 9-company: priorities, reorder recommendations and answers from the data.";

// Link previews (WhatsApp, Slack…) need absolute image URLs, hence metadataBase. The images themselves are
// opengraph-image.png files: app/ for 9-inventory, app/shop/ for the store.
export const metadata: Metadata = {
  metadataBase: new URL("https://9-company.vercel.app"),
  title: { default: "9-inventory", template: "%s · 9-inventory" },
  description,
  openGraph: { type: "website", siteName: "9-company", title: "9-inventory", description },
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
