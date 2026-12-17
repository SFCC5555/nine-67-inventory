import { describe, expect, it } from "vitest";
import { analyzeInventory } from "./analyze";
import { impactSummary } from "./impact";
import { sampleAsInventoryData } from "./sample-inventory-data";

describe("impactSummary on the sample data", () => {
  const data = sampleAsInventoryData();
  const run = (s: Partial<typeof data.settings>) => impactSummary(analyzeInventory({ ...data, settings: { ...data.settings, ...s } }));
  const base = run({});

  it("matches Today's totals", () => {
    const a = analyzeInventory(data);
    expect(base).toMatchObject({ alerts: a.ranked.length, usdAtRisk: a.totals.usdAtRisk, cashInExcess: a.totals.cashInExcess });
  });

  it("a higher service level buys more safety stock: more to order now", () => {
    const strict = run({ serviceLevel: 0.99 });
    expect(strict.orderValueNow).toBeGreaterThan(base.orderValueNow);
  });

  it("a longer excess threshold flags less cash as excess", () => {
    expect(run({ excessDays: 240 }).cashInExcess).toBeLessThan(base.cashInExcess);
  });
});
