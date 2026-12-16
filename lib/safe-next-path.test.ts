import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it.each(["/ops", "/ops/products", "/ops/products/HK-001?tab=suppliers", "/ops#ask"])("keeps internal ops path %s", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    ["an external URL", "https://evil.example"],
    ["a protocol-relative URL", "//evil.example/ops"],
    ["a backslash trick", "/ops\\..\\evil"],
    ["a non-ops page", "/settings"],
    ["a look-alike prefix", "/opsevil"],
    ["an empty value", ""],
    ["a non-string value", null],
  ])("falls back to /ops for %s", (_, value) => {
    expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN);
  });
});
