import { defineConfig } from "vitest/config";

// Unit tests for pure logic (lib/**, scripts/**), so a Node environment is enough.
export default defineConfig({
  // Resolve the "@/*" alias from tsconfig.json (built into Vite, no plugin needed).
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
