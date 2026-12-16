// Seeded pseudo-random generator: same seed => same sequence, so sample data is reproducible.

export type Random = {
  /** Float in [0, 1). */
  next: () => number;
  /** Float in [min, max). */
  between: (min: number, max: number) => number;
  /** Integer in [min, max] (both inclusive). */
  int: (min: number, max: number) => number;
  /** Normal (bell curve) value with the given mean and standard deviation. */
  normal: (mean: number, sd: number) => number;
  /** Log-normal value: many small values, a few very large ones (like sales per product). */
  logNormal: (mu: number, sigma: number) => number;
  /** Poisson count with the given average (e.g. customers buying today). */
  poisson: (lambda: number) => number;
  /** True with the given probability (0..1). */
  chance: (probability: number) => boolean;
  /** One random element of a non-empty array. */
  pick: <T>(items: readonly T[]) => T;
};

export function createRandom(seed: number): Random {
  // mulberry32: small, fast, public-domain PRNG with 32-bit state.
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const between = (min: number, max: number) => min + (max - min) * next();
  const int = (min: number, max: number) => Math.floor(between(min, max + 1));

  // Box-Muller transform: two uniform numbers => one normally distributed number.
  const normal = (mean: number, sd: number) => {
    const u = 1 - next(); // avoid log(0)
    const v = next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const logNormal = (mu: number, sigma: number) => Math.exp(normal(mu, sigma));
  const chance = (probability: number) => next() < probability;

  const poisson = (lambda: number) => {
    if (lambda <= 0) return 0;
    // Large averages: the normal approximation is accurate and much faster.
    if (lambda > 30) return Math.max(0, Math.round(normal(lambda, Math.sqrt(lambda))));
    // Knuth's algorithm: multiply uniforms until the product drops below e^-lambda.
    const limit = Math.exp(-lambda);
    let count = 0;
    let product = next();
    while (product > limit) {
      count++;
      product *= next();
    }
    return count;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new Error("pick() needs a non-empty array");
    return items[Math.floor(next() * items.length)];
  };

  return { next, between, int, normal, logNormal, poisson, chance, pick };
}
