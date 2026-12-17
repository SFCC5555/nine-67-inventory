import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({}) }));

const { availability, filterCatalog, parseShopFilters, LOW_STOCK } = await import("./shop");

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

describe("store search and filters", () => {
  const p = (sku: string, name: string, category: string, onHand: number) => ({ sku, name, category, price: 10, availability: availability(onHand) });
  const all = [
    p("PC-010", "Beard Oil, Lavender", "Personal Care", 200),
    p("PC-011", "Hand Cream, Lavender", "Personal Care", 4),
    p("HK-001", "Linen Tea Towel, Large", "Home & Kitchen", 0),
  ];
  const none = { q: "", category: null, stock: null };

  it("matches every word in the name or SKU, any case", () => {
    expect(filterCatalog(all, { ...none, q: "lavender" }).map((x) => x.sku)).toEqual(["PC-010", "PC-011"]);
    expect(filterCatalog(all, { ...none, q: "OIL lav" }).map((x) => x.sku)).toEqual(["PC-010"]);
    expect(filterCatalog(all, { ...none, q: "hk-001" }).map((x) => x.sku)).toEqual(["HK-001"]);
    expect(filterCatalog(all, { ...none, q: "towel oil" })).toEqual([]);
  });
  it("combines search, category and availability", () => {
    expect(filterCatalog(all, { q: "lavender", category: "Personal Care", stock: "low" }).map((x) => x.sku)).toEqual(["PC-011"]);
    expect(filterCatalog(all, { ...none, stock: "out" }).map((x) => x.sku)).toEqual(["HK-001"]);
    expect(filterCatalog(all, none)).toHaveLength(3);
  });
  it("ignores unknown or repeated query values", () => {
    expect(parseShopFilters({ q: "  oil ", category: "Nope", stock: "plenty" }, ["Pet"])).toEqual({ q: "oil", category: null, stock: null });
    expect(parseShopFilters({ q: ["a", "b"], category: "Pet", stock: "low" }, ["Pet"])).toEqual({ q: "", category: "Pet", stock: "low" });
  });
});
