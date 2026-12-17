import { describe, expect, it } from "vitest";
import { formatCount, formatDays, formatPercent, formatUnitPrice, formatUsd } from "./format";

describe("formatUsd", () => {
  it("shows whole dollars with thousands separators", () => {
    expect(formatUsd(385500)).toBe("$385,500");
    expect(formatUsd(54400.6)).toBe("$54,401");
    expect(formatUsd(0)).toBe("$0");
  });

  it("compacts large amounts for tiles", () => {
    expect(formatUsd(385500, { compact: true })).toBe("$385.5K");
    expect(formatUsd(703472, { compact: true })).toBe("$703.5K");
    expect(formatUsd(1430000, { compact: true })).toBe("$1.4M");
    expect(formatUsd(950, { compact: true })).toBe("$950");
  });

  it("keeps the sign on negatives", () => {
    expect(formatUsd(-30000)).toBe("-$30,000");
  });
});

describe("formatCount / formatDays / formatPercent", () => {
  it("formats counts", () => {
    expect(formatCount(1240)).toBe("1,240");
  });

  it("pluralizes days", () => {
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(33)).toBe("33 days");
    expect(formatDays(0)).toBe("0 days");
  });

  it("rounds percents", () => {
    expect(formatPercent(0.625)).toBe("63%");
    expect(formatPercent(1)).toBe("100%");
  });
});

describe("formatUnitPrice", () => {
  it("keeps the cents", () => {
    expect(formatUnitPrice(8.4)).toBe("$8.40");
    expect(formatUnitPrice(1234.5)).toBe("$1,234.50");
  });
});
