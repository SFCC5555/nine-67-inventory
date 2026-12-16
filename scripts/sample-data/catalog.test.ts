import { describe, expect, it } from "vitest";
import { buildCatalog, CATEGORIES } from "./catalog";
import { createRandom } from "./random";

const catalog = buildCatalog(createRandom(2026));

describe("buildCatalog", () => {
  it("matches the client's size: 200 products, 15 suppliers, 5 categories", () => {
    expect(catalog.products).toHaveLength(200);
    expect(catalog.suppliers).toHaveLength(15);
    expect(catalog.categories).toHaveLength(5);
  });

  it("gives every product a unique SKU and a unique name", () => {
    expect(new Set(catalog.products.map((p) => p.sku)).size).toBe(200);
    expect(new Set(catalog.products.map((p) => p.name)).size).toBe(200);
  });

  it("gives every product exactly one primary supplier", () => {
    for (const product of catalog.products) {
      const primaries = catalog.supplierProducts.filter((sp) => sp.sku === product.sku && sp.isPrimary);
      expect(primaries).toHaveLength(1);
    }
  });

  it("only links suppliers that serve the product's category", () => {
    for (const sp of catalog.supplierProducts) {
      const product = catalog.products.find((p) => p.sku === sp.sku)!;
      const supplier = catalog.suppliers.find((s) => s.code === sp.supplierCode)!;
      expect(supplier.categories).toContain(product.category);
    }
  });

  it("gives roughly 40 % of products an alternative supplier", () => {
    const alternatives = catalog.supplierProducts.filter((sp) => !sp.isPrimary).length;
    expect(alternatives).toBeGreaterThan(50);
    expect(alternatives).toBeLessThan(110);
  });

  it("keeps the primary supplier's margin inside the category range", () => {
    for (const sp of catalog.supplierProducts.filter((x) => x.isPrimary)) {
      const product = catalog.products.find((p) => p.sku === sp.sku)!;
      const [min, max] = CATEGORIES.find((c) => c.id === product.category)!.marginRange;
      const margin = 1 - sp.unitCost / product.unitPrice;
      expect(margin).toBeGreaterThanOrEqual(min - 0.01);
      expect(margin).toBeLessThanOrEqual(max + 0.01);
    }
  });

  it("normalizes every seasonality curve to an average of 1", () => {
    for (const category of CATEGORIES) {
      const mean = category.seasonality.reduce((s, v) => s + v, 0) / 12;
      expect(mean).toBeCloseTo(1, 6);
    }
  });

  it("is reproducible with the same seed", () => {
    expect(buildCatalog(createRandom(2026))).toEqual(catalog);
  });
});
