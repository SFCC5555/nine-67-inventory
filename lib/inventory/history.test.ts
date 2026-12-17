import { describe, expect, it } from "vitest";
import { weeklyTotals } from "./history";

describe("weeklyTotals", () => {
  it("sums each 7-day block and drops the last partial week", () => {
    const daily = [...new Array(7).fill(1), ...new Array(7).fill(2), 5, 5];
    expect(weeklyTotals(daily, "2025-12-15")).toEqual([
      { weekStart: "2025-12-15", units: 7 },
      { weekStart: "2025-12-22", units: 14 },
    ]);
  });

  it("turns a year of history into 52 weeks", () => {
    expect(weeklyTotals(new Array(365).fill(0), "2025-12-15")).toHaveLength(52);
  });
});
