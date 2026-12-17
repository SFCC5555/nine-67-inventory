// Read-only tools for the Inventory Agent. Each one validates its input with zod and answers from the same analysis
// the screens use (lib/inventory), so the agent quotes numbers computed by tested code, never its own math.
// Pure functions over the analysis: no database access here, nothing can be written.
import { z } from "zod";
import { addDays } from "@/lib/dates";
import type { InventoryAnalysis, ProductAnalysis } from "@/lib/inventory/analyze";
import {
  actionLine,
  alertLine,
  productStatus,
  recommendationLine,
  tradeOffLine,
  whyLine,
} from "@/lib/inventory/explain";
import { weeklyTotals } from "@/lib/inventory/history";
import { salesTotals } from "@/lib/inventory/sales";
import type { ValueAnalysis } from "@/lib/inventory/analytics";
import type { RoiAssumptions, valueRoi } from "@/lib/inventory/roi";

/** What the tools read besides the analysis: the stored Analytics value with its ROI (null if unavailable). */
export type ToolContext = {
  value: { value: ValueAnalysis; computedAt: string; assumptions: RoiAssumptions; roi: ReturnType<typeof valueRoi> } | null;
};

const sku = z.string().trim().min(1).max(40).describe("Product SKU, e.g. GS-014");
const category = z.string().trim().max(80).describe("Category name, e.g. 'Gifts & Seasonal'");
const reason = z.enum(["stockout", "excess", "late_po"]);

const r1 = (n: number) => Math.round(n * 10) / 10;
const money = (n: number) => Math.round(n);
const cover = (days: number) => (Number.isFinite(days) ? r1(days) : null);

function findProduct(analysis: InventoryAnalysis, raw: string) {
  const p = analysis.bySku.get(raw.trim().toUpperCase());
  if (!p) throw new ToolError(`No product with SKU ${raw}. Use find_products to search by name.`);
  return p;
}

function inCategory(p: ProductAnalysis, name?: string) {
  return !name || p.product.category.toLowerCase() === name.toLowerCase();
}

/** A tool input the model got wrong (unknown SKU, etc.): returned to Claude as an error it can correct. */
export class ToolError extends Error {}

function productSummary(p: ProductAnalysis, businessDate: string) {
  const { status, usdAtRisk } = productStatus(p.alerts, p.product.isActive);
  return {
    sku: p.product.sku,
    name: p.product.name,
    category: p.product.category,
    inStock: p.product.onHand,
    coverDays: cover(p.coverDays),
    stockoutDate: p.projection.stockoutDate,
    status,
    usdAtRisk: money(usdAtRisk),
    nextStep: p.product.isActive
      ? p.alerts[0]
        ? actionLine(p.alerts.find((a) => a.reason === status) ?? p.alerts[0], p.recommendation, businessDate)
        : recommendationLine(p.recommendation, businessDate)
      : "Inactive, not reordered",
  };
}

type ToolDef<S extends z.ZodType> = {
  description: string;
  input: S;
  run: (analysis: InventoryAnalysis, input: z.output<S>, ctx: ToolContext) => unknown;
  /** Short line for the "Data used" list in the panel. */
  label: (input: z.output<S>) => string;
};

const tool = <S extends z.ZodType>(def: ToolDef<S>) => def;

export const TOOLS = {
  get_priority_list: tool({
    description:
      "What needs attention first: alerts ranked by dollars at risk (stock-outs, excess stock, late purchase orders), " +
      "each with a one-line reason and the recommended action, plus the totals shown on the Today screen.",
    input: z.object({
      reason: reason.optional().describe("Only one kind of alert"),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    run: (a, { reason: only, limit }) => {
      const rows = a.ranked.filter((r) => !only || r.alert.reason === only);
      return {
        dataAsOf: a.businessDate,
        totals: {
          usdAtRisk: money(a.totals.usdAtRisk),
          stockoutsNext30Days: a.totals.stockoutsNext30Days,
          cashInExcess: money(a.totals.cashInExcess),
          latePurchaseOrders: a.totals.latePos,
        },
        alertCount: rows.length,
        alerts: rows.slice(0, limit).map((r, i) => ({
          rank: i + 1,
          sku: r.sku,
          name: r.name,
          category: r.category,
          reason: r.alert.reason,
          usdAtRisk: money(r.alert.usdAtRisk),
          why: alertLine(r.alert, a.businessDate),
          action: actionLine(r.alert, r.recommendation, a.businessDate),
        })),
      };
    },
    label: ({ reason: only, limit }) => `Priority list${only ? ` (${only})` : ""}, top ${limit}`,
  }),

  find_products: tool({
    description:
      "Search products by SKU or name words, optionally by category, status or supplier. Returns stock, days of " +
      "cover, stock-out date, status and next step. Use it to resolve a product mentioned by name, or to list the " +
      "products a supplier sells.",
    input: z.object({
      query: z.string().trim().max(80).optional().describe("Words from the SKU or name"),
      category: category.optional(),
      status: z.enum(["stockout", "excess", "late_po", "healthy", "inactive"]).optional(),
      supplier: z.string().trim().max(80).optional().describe("Supplier code (e.g. SUP-15) or part of its name"),
      primaryOnly: z.boolean().default(false).describe("With supplier: only products where it is the primary supplier"),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    run: (a, { query, category: cat, status, supplier, primaryOnly, limit }) => {
      const sup = supplier?.toLowerCase();
      const sells = (p: ProductAnalysis) =>
        !sup ||
        p.suppliers.some(
          (t) => (t.supplierCode.toLowerCase() === sup || t.supplierName.toLowerCase().includes(sup)) && (!primaryOnly || t.isPrimary),
        );
      const words = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const rows = a.products
        .filter((p) => words.every((w) => `${p.product.sku} ${p.product.name}`.toLowerCase().includes(w)))
        .filter((p) => inCategory(p, cat) && sells(p))
        .map((p) => productSummary(p, a.businessDate))
        .filter((p) => !status || p.status === status)
        .sort((x, y) => y.usdAtRisk - x.usdAtRisk);
      return {
        dataAsOf: a.businessDate,
        matches: rows.length,
        categories: [...new Set(a.products.map((p) => p.product.category))].sort(),
        products: rows.slice(0, limit),
      };
    },
    label: ({ query, category: cat, status, supplier }) => {
      const parts = [query && `"${query}"`, cat, status, supplier && `supplier ${supplier}`].filter(Boolean);
      return `Product search${parts.length ? `: ${parts.join(", ")}` : ""}`;
    },
  }),

  get_product_detail: tool({
    description:
      "Everything about one product: stock, demand forecast, days of cover, stock-out date, alerts, sales history " +
      "(weekly, last 12 months), open purchase orders and the reorder recommendation with its reasoning.",
    input: z.object({ sku }),
    run: (a, input) => {
      const p = findProduct(a, input.sku);
      const rec = p.recommendation;
      const weeks = weeklyTotals(p.product.dailyUnits, addDays(a.businessDate, -p.product.dailyUnits.length));
      const sum = (xs: number[]) => r1(xs.reduce((s, v) => s + v, 0));
      return {
        dataAsOf: a.businessDate,
        ...productSummary(p, a.businessDate),
        active: p.product.isActive,
        sellingPrice: p.product.unitPrice,
        unitCost: p.unitCost,
        forecastUnits: { next7Days: sum(p.forecast.slice(0, 7)), next30Days: sum(p.forecast.slice(0, 30)), next90Days: sum(p.forecast.slice(0, 90)) },
        sales: {
          last4Weeks: weeks.slice(-4).reduce((s, w) => s + w.units, 0),
          last52Weeks: weeks.reduce((s, w) => s + w.units, 0),
          bestWeek: weeks.reduce((b, w) => (w.units > b.units ? w : b), weeks[0] ?? { weekStart: null, units: 0 }),
        },
        alerts: p.alerts.map((al) => ({ reason: al.reason, usdAtRisk: money(al.usdAtRisk), why: alertLine(al, a.businessDate) })),
        openPurchaseOrders: p.openPos.map(({ line, arrival }) => ({
          poNumber: line.poNumber,
          supplierCode: line.supplierCode,
          units: line.qty,
          promised: line.expectedAt,
          expected: arrival.date,
          daysLate: arrival.daysLate,
        })),
        recommendation: {
          action: recommendationLine(rec, a.businessDate),
          status: rec.status,
          quantity: rec.chosen.qty,
          supplier: rec.chosen.supplierName,
          orderBy: rec.orderBy,
          arrives: rec.chosen.arrivesOn,
          orderCost: money(rec.chosen.orderCost),
          why: whyLine(rec),
          tradeOff: tradeOffLine(rec),
        },
      };
    },
    label: ({ sku: s }) => `Product detail: ${s.toUpperCase()}`,
  }),

  list_stockout_risks: tool({
    description:
      "Products projected to run out within a horizon (counting open purchase orders), soonest first, " +
      "with units of sales at risk and the recommended order.",
    input: z.object({
      horizonDays: z.number().int().min(1).max(180).default(30),
      category: category.optional(),
      limit: z.number().int().min(1).max(25).default(15),
    }),
    run: (a, { horizonDays, category: cat, limit }) => {
      const until = addDays(a.businessDate, horizonDays);
      const rows = a.products
        .filter((p) => p.product.isActive && inCategory(p, cat) && p.projection.stockoutDate && p.projection.stockoutDate <= until)
        .sort((x, y) => x.projection.stockoutDate!.localeCompare(y.projection.stockoutDate!))
        .map((p) => ({
          sku: p.product.sku,
          name: p.product.name,
          category: p.product.category,
          inStock: p.product.onHand,
          stockoutDate: p.projection.stockoutDate,
          action: recommendationLine(p.recommendation, a.businessDate),
        }));
      return { dataAsOf: a.businessDate, horizonEnds: until, count: rows.length, products: rows.slice(0, limit) };
    },
    label: ({ horizonDays, category: cat }) => `Stock-out risks, next ${horizonDays} days${cat ? `, ${cat}` : ""}`,
  }),

  list_excess_stock: tool({
    description:
      "Products with more stock than needed: days of cover at or above a threshold (default 120, the app's excess " +
      "setting), with the value of the stock beyond that threshold at cost (cash tied up).",
    input: z.object({
      minCoverDays: z.number().int().min(30).max(365).default(120),
      category: category.optional(),
      limit: z.number().int().min(1).max(25).default(15),
    }),
    run: (a, { minCoverDays, category: cat, limit }) => {
      const rows = a.products
        .filter((p) => p.product.isActive && inCategory(p, cat) && p.coverDays >= minCoverDays)
        .map((p) => {
          const needed = p.forecast.slice(0, minCoverDays).reduce((s, v) => s + v, 0);
          const excessUnits = Math.max(0, p.product.onHand - needed);
          return {
            sku: p.product.sku,
            name: p.product.name,
            category: p.product.category,
            inStock: p.product.onHand,
            coverDays: cover(p.coverDays),
            excessUnits: Math.round(excessUnits),
            excessValueAtCost: money(excessUnits * p.unitCost),
            unitsOnOrder: p.openPos.reduce((s, o) => s + o.line.qty, 0),
          };
        })
        .sort((x, y) => y.excessValueAtCost - x.excessValueAtCost);
      return {
        dataAsOf: a.businessDate,
        minCoverDays,
        count: rows.length,
        totalExcessValueAtCost: rows.reduce((s, r) => s + r.excessValueAtCost, 0),
        products: rows.slice(0, limit),
      };
    },
    label: ({ minCoverDays, category: cat }) => `Excess stock, ${minCoverDays}+ days of cover${cat ? `, ${cat}` : ""}`,
  }),

  get_reorder_recommendation: tool({
    description:
      "The reorder recommendation for one product and how every supplier that sells it compares: unit cost, lead " +
      "time (measured from past orders when there are enough), on-time rate, arrival date, quantity and cost, and " +
      "the trade-off against the primary supplier.",
    input: z.object({ sku }),
    run: (a, input) => {
      const p = findProduct(a, input.sku);
      const rec = p.recommendation;
      return {
        dataAsOf: a.businessDate,
        sku: p.product.sku,
        name: p.product.name,
        action: recommendationLine(rec, a.businessDate),
        status: rec.status,
        stockoutDate: rec.stockoutDate,
        orderBy: rec.orderBy,
        why: whyLine(rec),
        tradeOff: tradeOffLine(rec),
        noPrimarySupplier: rec.flags.noPrimary,
        noSupplier: rec.flags.noSupplier,
        suppliers: rec.options.map((o) => {
          const terms = p.suppliers.find((s) => s.supplierCode === o.supplierCode);
          const stats = a.supplierStats.get(o.supplierCode);
          return {
            supplier: o.supplierName,
            code: o.supplierCode,
            recommended: o.supplierCode === rec.chosen.supplierCode,
            primary: o.isPrimary,
            unitCost: o.unitCost,
            leadTimeDays: o.leadTimeDays,
            leadTimeSource: o.leadTimeSource,
            onTimeRate: stats?.onTimeRate ?? null,
            arrivesOn: o.arrivesOn,
            arrivesBeforeStockout: !rec.stockoutDate || o.arrivesOn <= rec.stockoutDate,
            minOrder: terms?.moq ?? null,
            casePack: terms?.casePack ?? null,
            safetyStock: Math.round(o.safetyStock),
            quantity: o.qty,
            orderCost: money(o.orderCost),
          };
        }),
      };
    },
    label: ({ sku: s }) => `Reorder recommendation: ${s.toUpperCase()}`,
  }),

  get_supplier_performance: tool({
    description:
      "Supplier reliability measured from purchase-order history: on-time rate, real vs. quoted lead time, average " +
      "delay when late, open late orders and how many products each supplies. Optionally one supplier by code or name.",
    input: z.object({ supplier: z.string().trim().max(80).optional().describe("Supplier code (e.g. SUP-03) or part of its name") }),
    run: (a, { supplier }) => {
      const q = supplier?.toLowerCase();
      const late = new Map(a.lateSuppliers.map((l) => [l.code, l]));
      const rows = [...a.supplierStats.values()]
        .filter((s) => !q || s.code.toLowerCase() === q || s.name.toLowerCase().includes(q))
        .map((s) => {
          const products = a.products.filter((p) => p.suppliers.some((t) => t.supplierCode === s.code));
          const l = late.get(s.code);
          return {
            code: s.code,
            name: s.name,
            location: `${s.city}, ${s.country}`,
            screen: `/ops/suppliers/${s.code}`,
            onTimeRate: s.onTimeRate,
            receivedOrders: s.receivedOrders,
            quotedLeadTimeDays: s.quotedLeadTimeDays,
            actualLeadTimeDays: s.avgActualLeadTimeDays,
            avgDelayDaysWhenLate: s.avgDelayDaysWhenLate,
            productsSupplied: products.length,
            primaryFor: products.filter((p) => p.suppliers.some((t) => t.supplierCode === s.code && t.isPrimary)).length,
            lateOpenOrders: l ? { poNumbers: l.poNumbers, maxDaysLate: l.maxDaysLate, units: l.units } : null,
          };
        })
        .sort((x, y) => (x.onTimeRate ?? 1) - (y.onTimeRate ?? 1));
      if (q && rows.length === 0) throw new ToolError(`No supplier matches "${supplier}". Call without a supplier to list all.`);
      return { dataAsOf: a.businessDate, suppliers: rows };
    },
    label: ({ supplier }) => (supplier ? `Supplier performance: ${supplier}` : "Supplier performance, all suppliers"),
  }),
  rank_products: tool({
    description:
      "Rank products by units sold or revenue over the last N days (best-sellers first, or slowest movers with " +
      "order 'asc'), optionally within a category. Active products only. Use for best-seller, top-seller, " +
      "slow-mover or 'what sells most' questions.",
    input: z.object({
      by: z.enum(["units", "revenue"]).default("units"),
      days: z.number().int().min(7).max(365).default(90).describe("Sales window ending yesterday (data date − 1)"),
      order: z.enum(["desc", "asc"]).default("desc").describe("desc = best-sellers, asc = slowest movers"),
      category: category.optional(),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    run: (a, { by, days, order, category: cat, limit }) => {
      const rows = a.products
        .filter((p) => p.product.isActive && inCategory(p, cat))
        .map((p) => ({ p, ...salesTotals(p.product.dailyUnits, p.product.unitPrice, days) }))
        .sort((x, y) => (order === "desc" ? 1 : -1) * (by === "units" ? y.units - x.units : y.revenue - x.revenue));
      return {
        dataAsOf: a.businessDate,
        window: `last ${days} days`,
        rankedBy: by,
        products: rows.slice(0, limit).map(({ p, units, revenue }, i) => ({
          rank: i + 1,
          ...productSummary(p, a.businessDate),
          unitsSold: units,
          revenue: money(revenue),
        })),
        moreInScreen: order === "desc" ? "/ops/products?sort=sales (Best-selling, 90 days)" : "/ops/products?sort=slow (Slowest-selling, 90 days)",
      };
    },
    label: ({ by, days, order, category: cat }) =>
      `${order === "desc" ? "Best-sellers" : "Slowest movers"} by ${by}, last ${days} days${cat ? `, ${cat}` : ""}`,
  }),
  get_analytics_summary: tool({
    description:
      "The app's business value (Analytics screen): yearly ROI with its assumptions and breakdown, the next-90-day " +
      "projection (following the app vs the spreadsheet process) and last year's backtest of stock-outs (how many, " +
      "margin lost, how many the app would have seen coming and prevented, costliest ones). Use for questions about " +
      "ROI, value, savings, payback, or how well the app predicts.",
    input: z.object({}),
    run: (_a, _input, { value: v }) => {
      if (!v) throw new ToolError("The Analytics value isn't available right now. Suggest opening the Analytics screen.");
      const { backtest, projection } = v.value;
      const s = backtest.summary;
      return {
        dataAsOf: v.value.businessDate,
        calculatedAt: v.computedAt,
        roi: {
          returnMultiple: v.roi.headline.roi === null ? null : r1(v.roi.headline.roi),
          benefitPerYear: money(v.roi.headline.benefit),
          netPerYear: money(v.roi.headline.net),
          paybackMonths: v.roi.headline.paybackMonths === null ? null : r1(v.roi.headline.paybackMonths),
          breakdownPerYear: {
            marginProtected: money(v.roi.marginProtectedPerYear),
            carryingCostAvoided: money(v.roi.carryingCostAvoidedPerYear),
            plannerTimeSaved: money(v.roi.headline.hoursSavedPerYear),
            appCost: -money(v.assumptions.appCostPerYear),
          },
          upsideBenefitPerYear: money(v.roi.upside.benefit),
          assumptions: v.assumptions,
          method:
            "Headline (conservative) = next-90-day projection vs the spreadsheet process, annualized, + carrying cost " +
            "on the lower average stock + planner hours − app cost. Upside uses last year's preventable margin instead.",
        },
        projectionNext90Days: {
          averageStockValue: { spreadsheet: money(projection.spreadsheet.avgInventoryValue), app: money(projection.app.avgInventoryValue) },
          marginLost: { spreadsheet: money(projection.spreadsheet.lostMargin), app: money(projection.app.lostMargin) },
        },
        backtestLast12Months: {
          stockouts: s.stockouts,
          marginLost: money(s.lostMargin),
          seenComing: s.warned,
          averageDaysOfWarning: r1(s.avgWarningDays),
          preventable: s.preventable,
          preventableMargin: money(s.preventableMargin),
          costliest: backtest.episodes.slice(0, 5).map((e) => ({
            sku: e.sku,
            name: e.name,
            started: e.start,
            daysOut: e.days,
            marginLost: money(e.lostMargin),
            firstWarning: e.firstWarning,
            preventable: e.preventable,
          })),
        },
      };
    },
    label: () => "Analytics: ROI, projection and backtest",
  }),
} satisfies Record<string, ToolDef<z.ZodType>>;

export type ToolName = keyof typeof TOOLS;

/** Tool definitions in the shape the Messages API expects (JSON Schema generated from the zod schemas). */
export function toolDefinitions() {
  return (Object.entries(TOOLS) as [ToolName, ToolDef<z.ZodType>][]).map(([name, def]) => {
    // The API wants the schema object itself; drop the "$schema" dialect marker zod adds.
    const schema = z.toJSONSchema(def.input, { io: "input" }) as Record<string, unknown>;
    delete schema.$schema;
    return { name, description: def.description, input_schema: schema as { type: "object"; [k: string]: unknown } };
  });
}

/** Validates and runs one tool call. Bad input or an unknown name comes back as an error result, never a crash. */
export function runTool(
  analysis: InventoryAnalysis,
  name: string,
  rawInput: unknown,
  ctx: ToolContext = { value: null },
): { ok: true; result: unknown; label: string } | { ok: false; error: string; label: string } {
  const def = (TOOLS as Record<string, ToolDef<z.ZodType>>)[name];
  if (!def) return { ok: false, error: `Unknown tool ${name}.`, label: name };
  const parsed = def.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, error: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`, label: name };
  }
  const label = def.label(parsed.data);
  try {
    return { ok: true, result: def.run(analysis, parsed.data, ctx), label };
  } catch (err) {
    if (err instanceof ToolError) return { ok: false, error: err.message, label };
    throw err;
  }
}
