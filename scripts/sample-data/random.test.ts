import { describe, expect, it } from "vitest";
import { createRandom } from "./random";

describe("createRandom", () => {
  it("returns the same sequence for the same seed", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("returns a different sequence for a different seed", () => {
    expect(createRandom(1).next()).not.toBe(createRandom(2).next());
  });

  it("keeps next() in [0, 1) and int() inside its inclusive range", () => {
    const r = createRandom(7);
    for (let i = 0; i < 10_000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = r.int(3, 5);
      expect([3, 4, 5]).toContain(n);
    }
  });

  it("produces a normal distribution with roughly the requested mean and sd", () => {
    const r = createRandom(99);
    const values = Array.from({ length: 20_000 }, () => r.normal(10, 2));
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
    expect(mean).toBeCloseTo(10, 1);
    expect(sd).toBeCloseTo(2, 1);
  });

  it("produces Poisson counts with the requested average, for small and large averages", () => {
    const r = createRandom(11);
    for (const lambda of [0.5, 4, 80]) {
      const values = Array.from({ length: 20_000 }, () => r.poisson(lambda));
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      expect(Math.abs(mean - lambda) / lambda).toBeLessThan(0.03);
      expect(values.every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
    }
    expect(r.poisson(0)).toBe(0);
  });

  it("makes log-normal values skewed: a few large values dominate the total", () => {
    const r = createRandom(5);
    const values = Array.from({ length: 1_000 }, () => r.logNormal(0, 1.2)).sort((a, b) => b - a);
    const total = values.reduce((s, v) => s + v, 0);
    const top20 = values.slice(0, 200).reduce((s, v) => s + v, 0);
    expect(top20 / total).toBeGreaterThan(0.5);
  });
});
