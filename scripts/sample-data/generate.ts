// Builds the whole sample dataset. Tests and the CSV writer both use this, so they see the same data.

import { buildCatalog, type Catalog } from "./catalog";
import { BUSINESS_DATE, HISTORY_DAYS, SEED, TARGET_YEARLY_REVENUE, WEB_SHARE } from "./config";
import { addDays } from "./dates";
import { buildDemand, type DemandHistory } from "./demand";
import { DEFAULT_INVENTORY_OPTIONS, simulateInventory, type InventoryHistory } from "./inventory";
import { createRandom } from "./random";
import { scenarioHooks } from "./scenarios";

export type SampleData = {
  businessDate: string;
  catalog: Catalog;
  demand: DemandHistory;
  inventory: InventoryHistory;
};

function run(demandRevenue: number): SampleData {
  const rnd = createRandom(SEED);
  const catalog = buildCatalog(rnd);
  const demand = buildDemand(rnd, catalog, {
    lastDay: addDays(BUSINESS_DATE, -1),
    days: HISTORY_DAYS,
    targetYearlyRevenue: demandRevenue,
    webShare: WEB_SHARE,
  });
  const inventory = simulateInventory(rnd, catalog, demand, DEFAULT_INVENTORY_OPTIONS, scenarioHooks(BUSINESS_DATE, SEED));
  return { businessDate: BUSINESS_DATE, catalog, demand, inventory };
}

/** Revenue actually sold (demand minus sales lost to stock-outs). */
export function soldRevenue(data: SampleData): number {
  let total = 0;
  for (const product of data.catalog.products) {
    const sold = data.inventory.sales.get(product.sku)!;
    for (let i = 0; i < sold.web.length; i++) total += (sold.web[i] + sold.retail[i]) * product.unitPrice;
  }
  return total;
}

/**
 * Stock-outs lose part of the demand, so we measure what was really sold and scale demand up until sold
 * revenue matches the client's USD 80M. A few passes converge because the effect is nearly proportional.
 */
export function generateSampleData(passes = 3): SampleData {
  let demandRevenue = TARGET_YEARLY_REVENUE;
  let data = run(demandRevenue);
  for (let i = 1; i < passes; i++) {
    demandRevenue *= TARGET_YEARLY_REVENUE / soldRevenue(data);
    data = run(demandRevenue);
  }
  return data;
}
