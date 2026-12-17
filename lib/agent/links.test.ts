import { describe, expect, it } from "vitest";
import { isAppPath } from "./links";

describe("isAppPath (which links in an answer become real links)", () => {
  it("accepts the app's ops screens", () => {
    for (const p of ["/ops", "/ops/analytics", "/ops/products/GS-014", "/ops?reason=stockout", "/ops/products?status=excess"]) {
      expect(isAppPath(p)).toBe(true);
    }
  });
  it("rejects outside sites, other app areas and tricks", () => {
    for (const p of ["https://evil.example", "//evil.example", "javascript:alert(1)", "/login", "/opsx", "/ops/../login", "/ops/products/<b>"]) {
      expect(isAppPath(p)).toBe(false);
    }
  });
});
