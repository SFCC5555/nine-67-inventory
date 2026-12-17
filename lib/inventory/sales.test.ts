import { describe, expect, it } from "vitest";
import { salesTotals } from "./sales";

describe("salesTotals", () => {
  it("sums only the last N days and prices them", () => {
    expect(salesTotals([100, 1, 2, 3], 10, 3)).toEqual({ units: 6, revenue: 60 });
  });
  it("uses the whole history when it is shorter than the window", () => {
    expect(salesTotals([4, 5], 2, 90)).toEqual({ units: 9, revenue: 18 });
  });
});
