import { defineConfig } from "vitest/config";

// Unit tests for pure logic (lib/**, scripts/**) and database tests on in-memory Postgres (supabase/**).
export default defineConfig({
  // Resolve the "@/*" alias from tsconfig.json (built into Vite, no plugin needed).
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    // Run in Ecuador's time zone (UTC-5): any date that silently shifts a day makes a test fail.
    env: { TZ: "America/Guayaquil" },
    include: ["lib/**/*.test.ts", "scripts/**/*.test.ts", "supabase/**/*.test.ts"],
  },
});
