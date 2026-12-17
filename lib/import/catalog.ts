// What the Data sources screen and the template's "Read me" tab say about each dataset, with one example row.
import type { Dataset } from "./datasets";

/** Largest payload sent for one tab (server actions accept up to 4 MB; Vercel 4.5 MB). */
export const MAX_IMPORT_BYTES = 3.8 * 1024 * 1024;
/** Largest workbook a user may choose. */
export const MAX_WORKBOOK_BYTES = 15 * 1024 * 1024;

export const DATASET_INFO: Record<Dataset, { title: string; description: string; example: string[] }> = {
  suppliers: {
    title: "Suppliers",
    description: "Who you buy from and the lead time they quote.",
    example: ["SUP-01", "Carolina Home Goods", "Charlotte", "United States", "10"],
  },
  products: {
    title: "Products",
    description: "The catalog: SKU, name, category, price and whether it is still sold.",
    example: ["HK-001", "Linen Tea Towel, Large", "Home & Kitchen", "48.99", "true"],
  },
  supplier_products: {
    title: "Supplier terms",
    description: "Cost, minimum order and case pack for each product and supplier; one primary supplier per product.",
    example: ["HK-001", "SUP-01", "22.00", "500", "6", "true"],
  },
  inventory: {
    title: "Stock",
    description: "Units in stock today for each product.",
    example: ["HK-001", "146"],
  },
  sales: {
    title: "Sales",
    description: "Units sold per product, day and channel (retail or web). Days with no row had no sales.",
    example: ["2026-01-15", "HK-001", "web", "2"],
  },
  purchase_orders: {
    title: "Purchase orders",
    description: "One row per order line. Leave received_at empty while the order is open.",
    example: ["PO-2026-0001", "SUP-01", "open", "2026-12-01", "2026-12-20", "", "HK-001", "500"],
  },
};
