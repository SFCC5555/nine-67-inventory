import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({}) }));

const { availability, LOW_STOCK } = await import("./shop");

describe("availability (what a shopper sees)", () => {
  it("hides exact stock unless it is low", () => {
    expect(availability(500)).toEqual({ band: "in_stock", left: null });
    expect(availability(LOW_STOCK + 1)).toEqual({ band: "in_stock", left: null });
    expect(availability(LOW_STOCK)).toEqual({ band: "low", left: LOW_STOCK });
    expect(availability(1)).toEqual({ band: "low", left: 1 });
  });
  it("is out of stock at zero (and never negative)", () => {
    expect(availability(0)).toEqual({ band: "out", left: null });
    expect(availability(-3)).toEqual({ band: "out", left: null });
  });
});
