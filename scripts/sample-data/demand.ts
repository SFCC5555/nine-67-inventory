// Daily customer demand per product and channel (what customers wanted to buy).
// Actual sales are derived later from demand and available stock, so stock-outs show up as lost sales.

import type { Catalog, Category, Product } from "./catalog";
import { dayOfMonth, daysEndingOn, daysInMonth, monthIndex, weekday } from "./dates";
import type { Random } from "./random";

export type ChannelSeries = { web: number[]; retail: number[] };

export type DemandHistory = {
  /** History days, oldest first. Index i in every series refers to dates[i]. */
  dates: string[];
  bySku: Map<string, ChannelSeries>;
  /** hidden: expected units/day today (before season), used to size stock and orders. */
  baseDailyUnits: Map<string, number>;
};

export type DemandOptions = {
  lastDay: string;
  days: number;
  targetYearlyRevenue: number;
  webShare: number;
};

// Web shoppers buy a bit more on weekends (Sun..Sat), normalized to average 1.
const WEB_WEEKDAY = (() => {
  const raw = [1.15, 0.95, 0.95, 0.95, 1, 1, 1.2];
  const mean = raw.reduce((s, v) => s + v, 0) / raw.length;
  return raw.map((v) => v / mean);
})();

/** Season factor for a date, interpolated between month centers so there are no jumps on the 1st. */
export function seasonalFactor(category: Category, iso: string): number {
  const position = monthIndex(iso) + (dayOfMonth(iso) - 0.5) / daysInMonth(iso) - 0.5;
  const from = Math.floor(position);
  const weight = position - from;
  const curve = category.seasonality;
  const at = (m: number) => curve[((m % 12) + 12) % 12];
  return at(from) * (1 - weight) + at(from + 1) * weight;
}

/** Growth factor: 1 on the last history day, smaller in the past for growing categories. */
const growthFactor = (category: Category, dayIndex: number, days: number) =>
  Math.pow(1 + category.yearlyGrowth, (dayIndex - (days - 1)) / 365);

export function buildDemand(rnd: Random, catalog: Catalog, options: DemandOptions): DemandHistory {
  const { lastDay, days, targetYearlyRevenue, webShare } = options;
  const dates = daysEndingOn(lastDay, days);
  const categoryOf = new Map(catalog.categories.map((c) => [c.id, c]));

  // Shape of each product's year (season x growth), before scaling to units.
  const shapes = new Map<string, number[]>();
  for (const product of catalog.products) {
    const category = categoryOf.get(product.category)!;
    shapes.set(product.sku, dates.map((d, i) => seasonalFactor(category, d) * growthFactor(category, i, days)));
  }

  const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
  const expectedRevenue = (p: Product, dailyUnits: number) => p.unitPrice * dailyUnits * sum(shapes.get(p.sku)!);

  // Slow movers get a fixed low demand; the rest is scaled so total expected revenue equals the target.
  const baseDailyUnits = new Map<string, number>();
  for (const p of catalog.products.filter((x) => x.slowMover)) {
    baseDailyUnits.set(p.sku, rnd.between(0.2, 0.9));
  }
  const slowRevenue = sum(
    catalog.products.filter((p) => p.slowMover).map((p) => expectedRevenue(p, baseDailyUnits.get(p.sku)!)),
  );
  const regular = catalog.products.filter((p) => !p.slowMover);
  const weightedRevenue = sum(regular.map((p) => expectedRevenue(p, p.demandWeight)));
  const unitsPerWeight = (targetYearlyRevenue * (days / 365) - slowRevenue) / weightedRevenue;
  for (const p of regular) baseDailyUnits.set(p.sku, p.demandWeight * unitsPerWeight);

  const bySku = new Map<string, ChannelSeries>();
  for (const product of catalog.products) {
    const base = baseDailyUnits.get(product.sku)!;
    bySku.set(product.sku, simulateProduct(rnd, product, base, shapes.get(product.sku)!, dates, webShare));
  }

  return { dates, bySku, baseDailyUnits };
}

function simulateProduct(
  rnd: Random,
  product: Product,
  base: number,
  shape: number[],
  dates: string[],
  webShare: number,
): ChannelSeries {
  // Retailers order this product once a week, on a fixed weekday (Mon..Fri).
  const orderWeekday = rnd.int(1, 5);
  const web: number[] = [];
  const retail: number[] = [];
  let retailBacklog = 0; // retail demand accumulated since the last weekly order

  dates.forEach((date, i) => {
    const expected = base * shape[i];
    web.push(rnd.poisson(expected * webShare * WEB_WEEKDAY[weekday(date)]));

    retailBacklog += expected * (1 - webShare);
    if (weekday(date) === orderWeekday) {
      // Order size varies around the week's demand: log-normal noise, mu = -sigma²/2 keeps its mean at 1.
      const sigma = 0.25;
      const noise = rnd.logNormal(-(sigma ** 2) / 2, sigma);
      retail.push(rnd.poisson(retailBacklog * noise));
      retailBacklog = 0;
    } else {
      retail.push(0);
    }
  });

  return { web, retail };
}
