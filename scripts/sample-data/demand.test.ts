import { describe, expect, it } from "vitest";
import { buildCatalog, CATEGORIES, SLOW_MOVER_COUNT } from "./catalog";
import { BUSINESS_DATE, HISTORY_DAYS, SEED, TARGET_YEARLY_REVENUE, WEB_SHARE } from "./config";
import { addDays, monthIndex } from "./dates";
import { buildDemand, seasonalFactor } from "./demand";
import { createRandom } from "./random";

const build = () => {
  const rnd = createRandom(SEED);
  const catalog = buildCatalog(rnd);
  const demand = buildDemand(rnd, catalog, {
    lastDay: addDays(BUSINESS_DATE, -1),
    days: HISTORY_DAYS,
    targetYearlyRevenue: TARGET_YEARLY_REVENUE,
    webShare: WEB_SHARE,
  });
  return { catalog, demand };
};

const { catalog, demand } = build();
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
const priceOf = new Map(catalog.products.map((p) => [p.sku, p.unitPrice]));
const revenueOf = (sku: string) => {
  const s = demand.bySku.get(sku)!;
  return (sum(s.web) + sum(s.retail)) * priceOf.get(sku)!;
};

/** Units of a category in a given month (0 = Jan). */
const categoryMonthUnits = (categoryId: string, month: number) =>
  catalog.products
    .filter((p) => p.category === categoryId)
    .reduce((total, p) => {
      const s = demand.bySku.get(p.sku)!;
      return total + demand.dates.reduce(
        (t, d, i) => (monthIndex(d) === month ? t + s.web[i] + s.retail[i] : t), 0);
    }, 0);

describe("buildDemand", () => {
  it("covers the 365 days before the business date", () => {
    expect(demand.dates).toHaveLength(365);
    expect(demand.dates.at(-1)).toBe("2026-12-14");
    expect(demand.dates[0]).toBe("2025-12-15");
  });

  it("adds up to about USD 80M of yearly revenue", () => {
    const total = sum(catalog.products.map((p) => revenueOf(p.sku)));
    expect(Math.abs(total - TARGET_YEARLY_REVENUE) / TARGET_YEARLY_REVENUE).toBeLessThan(0.03);
  });

  it("concentrates revenue: the top 20 % of products bring 60–80 % of it", () => {
    const revenues = catalog.products.map((p) => revenueOf(p.sku)).sort((a, b) => b - a);
    const share = sum(revenues.slice(0, 40)) / sum(revenues);
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.8);
  });

  it("splits units roughly 30 % web / 70 % retail", () => {
    let web = 0;
    let all = 0;
    for (const s of demand.bySku.values()) {
      web += sum(s.web);
      all += sum(s.web) + sum(s.retail);
    }
    expect(web / all).toBeGreaterThan(0.27);
    expect(web / all).toBeLessThan(0.33);
  });

  it("makes retail lumpy: orders on about one day per week", () => {
    const s = demand.bySku.get(catalog.products[0].sku)!;
    const orderDays = s.retail.filter((u) => u > 0).length;
    expect(orderDays).toBeGreaterThan(40);
    expect(orderDays).toBeLessThanOrEqual(53);
  });

  it("follows each category's season", () => {
    expect(categoryMonthUnits("outdoor_garden", 6)).toBeGreaterThan(3 * categoryMonthUnits("outdoor_garden", 0));
    expect(categoryMonthUnits("gifts_seasonal", 11)).toBeGreaterThan(3 * categoryMonthUnits("gifts_seasonal", 5));
  });

  it("interpolates the season smoothly across month boundaries", () => {
    const outdoor = CATEGORIES.find((c) => c.id === "outdoor_garden")!;
    const jump = Math.abs(seasonalFactor(outdoor, "2026-05-01") - seasonalFactor(outdoor, "2026-04-30"));
    expect(jump).toBeLessThan(0.05);
  });

  it("has the planned slow movers, all selling under one unit a day", () => {
    const slow = catalog.products.filter((p) => p.slowMover);
    expect(slow).toHaveLength(SLOW_MOVER_COUNT);
    for (const p of slow) expect(demand.baseDailyUnits.get(p.sku)!).toBeLessThan(1);
  });

  it("is reproducible with the same seed", () => {
    expect(build().demand).toEqual(demand);
  });
});
