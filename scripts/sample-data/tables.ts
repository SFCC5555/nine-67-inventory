// Turns the generated dataset into the six import files (one per dataset). Hidden fields are left out.

import type { CsvValue } from "./csv";
import type { SampleData } from "./generate";

export type Table = { file: string; columns: string[]; rows: CsvValue[][] };

export function buildTables(data: SampleData): Table[] {
  const { catalog, demand, inventory } = data;
  const categoryName = new Map(catalog.categories.map((c) => [c.id, c.name]));

  const sales: CsvValue[][] = [];
  demand.dates.forEach((date, i) => {
    for (const product of catalog.products) {
      const sold = inventory.sales.get(product.sku)!;
      // Only days with sales are exported, like a real sales report (no row = zero units).
      if (sold.retail[i] > 0) sales.push([date, product.sku, "retail", sold.retail[i]]);
      if (sold.web[i] > 0) sales.push([date, product.sku, "web", sold.web[i]]);
    }
  });

  return [
    {
      file: "suppliers.csv",
      columns: ["code", "name", "city", "country", "quoted_lead_time_days"],
      rows: catalog.suppliers.map((s) => [s.code, s.name, s.city, s.country, s.quotedLeadTimeDays]),
    },
    {
      file: "products.csv",
      columns: ["sku", "name", "category", "unit_price", "is_active"],
      rows: catalog.products.map((p) => [p.sku, p.name, categoryName.get(p.category)!, p.unitPrice.toFixed(2), true]),
    },
    {
      file: "supplier_products.csv",
      columns: ["sku", "supplier_code", "unit_cost", "moq", "case_pack", "is_primary"],
      rows: catalog.supplierProducts.map((sp) => [
        sp.sku, sp.supplierCode, sp.unitCost.toFixed(2), sp.moq, sp.casePack, sp.isPrimary,
      ]),
    },
    {
      file: "inventory.csv",
      columns: ["sku", "on_hand"],
      rows: catalog.products.map((p) => [p.sku, inventory.onHand.get(p.sku)!]),
    },
    {
      file: "sales.csv",
      columns: ["date", "sku", "channel", "units"],
      rows: sales,
    },
    {
      file: "purchase_orders.csv",
      columns: ["po_number", "supplier_code", "status", "ordered_at", "expected_at", "received_at", "sku", "qty"],
      rows: inventory.purchaseOrders.flatMap((po) =>
        po.lines.map((line) => [
          po.poNumber, po.supplierCode, po.status, po.orderedAt, po.expectedAt, po.receivedAt, line.sku, line.qty,
        ]),
      ),
    },
  ];
}
