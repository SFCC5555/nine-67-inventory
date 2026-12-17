import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Data imports send the whole CSV to a server action (sales.csv is ~1.6 MB). Vercel caps bodies at 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  // The product is the ops app; the demo store lives at /shop. Temporary (307) so browsers don't cache it forever.
  async redirects() {
    return [{ source: "/", destination: "/ops", permanent: false }];
  },
  // "Reset demo" (Data sources) re-imports the sample CSVs at runtime: ship them with that route's function.
  outputFileTracingIncludes: {
    "/ops/tools/data-sources": ["./sample-data/*.csv"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
