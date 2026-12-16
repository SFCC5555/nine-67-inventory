// Catalog for the sample data: categories, suppliers, products and who supplies what.
// Fields marked "hidden" drive the generator but are not exported: the app must infer them from history.

import type { Random } from "./random";

export type CategoryId = "home_kitchen" | "personal_care" | "outdoor_garden" | "gifts_seasonal" | "pet";

export type Category = {
  id: CategoryId;
  name: string;
  skuPrefix: string;
  productCount: number;
  priceRange: [number, number];
  /** Gross margin range at the primary supplier's cost. */
  marginRange: [number, number];
  /** Demand multiplier per month (Jan..Dec), normalized to average 1. */
  seasonality: number[];
  /** Yearly demand growth (e.g. 0.15 = +15 %/year). */
  yearlyGrowth: number;
  items: string[];
  variants: string[];
};

export type Region = "US" | "MX" | "ASIA";

export type Supplier = {
  code: string;
  name: string;
  city: string;
  country: string;
  region: Region;
  quotedLeadTimeDays: number;
  categories: CategoryId[];
  /** hidden: probability that a PO arrives on time. */
  onTimeRate: number;
  /** hidden: average extra days when a PO is late. */
  avgDelayDays: number;
  /** hidden: cost multiplier vs. the category's base cost (lower = cheaper). */
  costFactor: number;
};

export type Product = {
  sku: string;
  name: string;
  category: CategoryId;
  unitPrice: number;
  /** hidden: relative demand weight (log-normal); scaled to revenue later. */
  demandWeight: number;
  /** hidden: cost before the supplier's cost factor. */
  baseCost: number;
  /** hidden: sells under one unit a day (candidate for excess stock). */
  slowMover: boolean;
};

export type SupplierProduct = {
  sku: string;
  supplierCode: string;
  unitCost: number;
  moq: number;
  casePack: number;
  isPrimary: boolean;
};

export type Catalog = {
  categories: Category[];
  suppliers: Supplier[];
  products: Product[];
  supplierProducts: SupplierProduct[];
};

const normalize = (values: number[]) => {
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return values.map((v) => v / mean);
};

export const CATEGORIES: Category[] = [
  {
    id: "home_kitchen",
    name: "Home & Kitchen",
    skuPrefix: "HK",
    productCount: 50,
    priceRange: [12, 60],
    marginRange: [0.45, 0.6],
    seasonality: normalize([0.9, 0.85, 0.9, 0.95, 0.95, 0.95, 0.95, 1, 1, 1.05, 1.2, 1.3]),
    yearlyGrowth: 0.03,
    items: ["Bamboo Cutting Board", "Ceramic Mug", "Glass Storage Jar", "Linen Tea Towel", "Cast Iron Skillet",
      "Stoneware Bowl", "Herb Keeper", "Pour-Over Coffee Set", "Utensil Crock", "Cotton Placemat"],
    variants: ["Small", "Large", "Set of 2", "Set of 4", "Sage", "Charcoal"],
  },
  {
    id: "personal_care",
    name: "Personal Care",
    skuPrefix: "PC",
    productCount: 45,
    priceRange: [6, 35],
    marginRange: [0.55, 0.7],
    seasonality: normalize([1, 0.95, 1, 1, 1, 1.02, 1.02, 1, 1, 1, 1, 1.05]),
    yearlyGrowth: 0.05,
    items: ["Shea Body Lotion", "Charcoal Face Wash", "Lip Balm", "Bamboo Toothbrush", "Hand Cream",
      "Dry Shampoo", "Bath Salts", "Shower Steamers", "Beard Oil"],
    variants: ["Unscented", "Lavender", "Citrus", "Travel Size", "Family Size"],
  },
  {
    id: "outdoor_garden",
    name: "Outdoor & Garden",
    skuPrefix: "OG",
    productCount: 40,
    priceRange: [15, 120],
    marginRange: [0.4, 0.55],
    seasonality: normalize([0.4, 0.45, 0.7, 1.1, 1.6, 1.9, 1.9, 1.6, 1, 0.6, 0.4, 0.4]),
    yearlyGrowth: 0.04,
    items: ["Raised Garden Bed", "Solar Path Light", "Insulated Water Bottle", "Folding Camp Chair",
      "Planter Box", "Hose Nozzle", "Picnic Blanket", "Bird Feeder"],
    variants: ["Small", "Large", "Green", "Sand", "2-Pack"],
  },
  {
    id: "gifts_seasonal",
    name: "Gifts & Seasonal",
    skuPrefix: "GS",
    productCount: 30,
    priceRange: [10, 80],
    marginRange: [0.5, 0.65],
    seasonality: normalize([0.5, 0.6, 0.5, 0.55, 0.7, 0.6, 0.6, 0.6, 0.7, 0.9, 2.4, 3.5]),
    yearlyGrowth: 0.02,
    items: ["Soy Candle", "Holiday Ornament Set", "Gift Box", "Advent Calendar", "Wool Throw", "Photo Frame"],
    variants: ["Classic", "Deluxe", "Red", "Gold", "Mini"],
  },
  {
    id: "pet",
    name: "Pet",
    skuPrefix: "PT",
    productCount: 35,
    priceRange: [8, 50],
    marginRange: [0.4, 0.55],
    seasonality: normalize([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
    yearlyGrowth: 0.15,
    items: ["Chew Toy", "Pet Bed", "Slow Feeder Bowl", "Grooming Brush", "Training Treats", "Leash", "Cat Scratcher"],
    variants: ["Small", "Medium", "Large", "Blue", "Grey"],
  },
];

// Fictional suppliers. Profiles: US = fast, reliable, expensive; MX = middle; ASIA = slow, less reliable, cheap.
export const SUPPLIERS: Supplier[] = [
  { code: "SUP-01", name: "Carolina Home Goods", city: "Charlotte", country: "United States", region: "US",
    quotedLeadTimeDays: 10, categories: ["home_kitchen", "gifts_seasonal"], onTimeRate: 0.96, avgDelayDays: 3, costFactor: 1.2 },
  { code: "SUP-02", name: "Lakeshore Naturals", city: "Milwaukee", country: "United States", region: "US",
    quotedLeadTimeDays: 7, categories: ["personal_care"], onTimeRate: 0.97, avgDelayDays: 2, costFactor: 1.18 },
  { code: "SUP-03", name: "Prairie Outdoor Supply", city: "Denver", country: "United States", region: "US",
    quotedLeadTimeDays: 12, categories: ["outdoor_garden"], onTimeRate: 0.94, avgDelayDays: 4, costFactor: 1.22 },
  { code: "SUP-04", name: "Harbor Pet Co.", city: "Portland", country: "United States", region: "US",
    quotedLeadTimeDays: 9, categories: ["pet"], onTimeRate: 0.95, avgDelayDays: 3, costFactor: 1.15 },
  { code: "SUP-05", name: "Bluegrass Gift Works", city: "Louisville", country: "United States", region: "US",
    quotedLeadTimeDays: 14, categories: ["gifts_seasonal", "home_kitchen"], onTimeRate: 0.93, avgDelayDays: 4, costFactor: 1.25 },
  { code: "SUP-06", name: "Industrias Sierra Norte", city: "Monterrey", country: "Mexico", region: "MX",
    quotedLeadTimeDays: 21, categories: ["home_kitchen", "outdoor_garden"], onTimeRate: 0.88, avgDelayDays: 6, costFactor: 1.05 },
  { code: "SUP-07", name: "Grupo Jalisco Manufactura", city: "Guadalajara", country: "Mexico", region: "MX",
    quotedLeadTimeDays: 18, categories: ["personal_care", "gifts_seasonal"], onTimeRate: 0.9, avgDelayDays: 5, costFactor: 1.0 },
  { code: "SUP-08", name: "Bajío Pet Products", city: "León", country: "Mexico", region: "MX",
    quotedLeadTimeDays: 25, categories: ["pet"], onTimeRate: 0.85, avgDelayDays: 7, costFactor: 1.03 },
  { code: "SUP-09", name: "Pearl River Housewares", city: "Shenzhen", country: "China", region: "ASIA",
    quotedLeadTimeDays: 50, categories: ["home_kitchen"], onTimeRate: 0.82, avgDelayDays: 12, costFactor: 0.85 },
  { code: "SUP-10", name: "Ningbo Garden Industries", city: "Ningbo", country: "China", region: "ASIA",
    quotedLeadTimeDays: 55, categories: ["outdoor_garden"], onTimeRate: 0.78, avgDelayDays: 14, costFactor: 0.82 },
  { code: "SUP-11", name: "Yiwu Festive Trading", city: "Yiwu", country: "China", region: "ASIA",
    quotedLeadTimeDays: 45, categories: ["gifts_seasonal"], onTimeRate: 0.8, avgDelayDays: 12, costFactor: 0.8 },
  { code: "SUP-12", name: "Guangzhou Care Labs", city: "Guangzhou", country: "China", region: "ASIA",
    quotedLeadTimeDays: 48, categories: ["personal_care"], onTimeRate: 0.84, avgDelayDays: 10, costFactor: 0.84 },
  { code: "SUP-13", name: "Saigon Craft Export", city: "Ho Chi Minh City", country: "Vietnam", region: "ASIA",
    quotedLeadTimeDays: 52, categories: ["home_kitchen", "gifts_seasonal"], onTimeRate: 0.8, avgDelayDays: 11, costFactor: 0.86 },
  { code: "SUP-14", name: "Haiphong Pet Supply", city: "Haiphong", country: "Vietnam", region: "ASIA",
    quotedLeadTimeDays: 58, categories: ["pet"], onTimeRate: 0.79, avgDelayDays: 13, costFactor: 0.83 },
  // The cheapest option is also the least reliable: a real trade-off for the recommendation.
  { code: "SUP-15", name: "Coastal Value Imports", city: "Chennai", country: "India", region: "ASIA",
    quotedLeadTimeDays: 55, categories: ["home_kitchen", "outdoor_garden", "pet"], onTimeRate: 0.55, avgDelayDays: 21, costFactor: 0.72 },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
// Prices end in .99 or .49, like real shelf prices.
const shelfPrice = (n: number) => Math.max(1, Math.floor(n)) + (n % 1 < 0.5 ? 0.49 : 0.99);

const MOQ_BY_REGION: Record<Region, [number, number]> = { US: [50, 200], MX: [200, 500], ASIA: [500, 2000] };
const CASE_PACKS = [6, 12, 24, 48];

function supplierProduct(rnd: Random, product: Product, supplier: Supplier, isPrimary: boolean): SupplierProduct {
  const [minMoq, maxMoq] = MOQ_BY_REGION[supplier.region];
  const moqStep = supplier.region === "US" ? 10 : 100;
  return {
    sku: product.sku,
    supplierCode: supplier.code,
    unitCost: round2(product.baseCost * supplier.costFactor),
    moq: Math.round(rnd.int(minMoq, maxMoq) / moqStep) * moqStep,
    casePack: rnd.pick(CASE_PACKS),
    isPrimary,
  };
}

export function buildCatalog(rnd: Random): Catalog {
  const products: Product[] = [];
  const supplierProducts: SupplierProduct[] = [];

  for (const category of CATEGORIES) {
    const serving = SUPPLIERS.filter((s) => s.categories.includes(category.id));
    // Unique names: every item x variant combination, shuffled, then take what the category needs.
    const names = category.items.flatMap((item) => category.variants.map((variant) => `${item}, ${variant}`));
    const shuffled = names.map((name) => ({ name, key: rnd.next() })).sort((a, b) => a.key - b.key);
    if (shuffled.length < category.productCount) throw new Error(`Not enough names for ${category.id}`);

    for (let i = 0; i < category.productCount; i++) {
      const unitPrice = shelfPrice(rnd.between(...category.priceRange));
      const primary = rnd.pick(serving);
      // Base cost chosen so the primary supplier gives a margin inside the category's range.
      const margin = rnd.between(...category.marginRange);
      const baseCost = (unitPrice * (1 - margin)) / primary.costFactor;

      const product: Product = {
        sku: `${category.skuPrefix}-${String(i + 1).padStart(3, "0")}`,
        name: shuffled[i].name,
        category: category.id,
        unitPrice,
        // sigma 1.3 => top 20 % of products carry roughly 70 % of demand (Pareto-like).
        demandWeight: rnd.logNormal(0, 1.3),
        baseCost,
        slowMover: false,
      };
      products.push(product);
      supplierProducts.push(supplierProduct(rnd, product, primary, true));

      // ~40 % get an alternative from a different region: the trade-off the recommendation explains.
      const alternatives = serving.filter((s) => s.region !== primary.region);
      if (alternatives.length > 0 && rnd.chance(0.4)) {
        supplierProducts.push(supplierProduct(rnd, product, rnd.pick(alternatives), false));
      }
    }
  }

  // Scenario: best-sellers bought in Asia always have a closer (faster, pricier) alternative,
  // so the recommendation can show the "pay more, arrive sooner" trade-off.
  const byWeight = [...products].sort((a, b) => b.demandWeight - a.demandWeight);
  for (const product of byWeight.slice(0, BEST_SELLER_COUNT)) {
    const links = supplierProducts.filter((sp) => sp.sku === product.sku);
    const primary = SUPPLIERS.find((s) => s.code === links.find((l) => l.isPrimary)!.supplierCode)!;
    if (primary.region !== "ASIA" || links.length > 1) continue;
    const closer = SUPPLIERS.filter((s) => s.region !== "ASIA" && s.categories.includes(product.category));
    supplierProducts.push(supplierProduct(rnd, product, rnd.pick(closer), false));
  }

  // Pick a fixed number of slow movers at random (not left to chance, the demo needs them).
  const order = products.map((p) => ({ p, key: rnd.next() })).sort((a, b) => a.key - b.key);
  order.slice(0, SLOW_MOVER_COUNT).forEach(({ p }) => (p.slowMover = true));

  return { categories: CATEGORIES, suppliers: SUPPLIERS, products, supplierProducts };
}

export const SLOW_MOVER_COUNT = 25;
export const BEST_SELLER_COUNT = 30;
