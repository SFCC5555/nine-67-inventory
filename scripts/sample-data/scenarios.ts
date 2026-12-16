// Demo scenarios planted on top of the natural simulation. Everything forced lives here, so it is explicit.

import { daysBetween } from "./dates";
import type { InventoryHooks } from "./inventory";
import { createRandom } from "./random";

/** Suppliers below this on-time rate are the ones whose recent orders we make late. */
const UNRELIABLE_ON_TIME_RATE = 0.85;
/** POs due in the last week before the business date become late (still open today). */
const LATE_WINDOW_DAYS = 7;

export function scenarioHooks(businessDate: string, seed: number): InventoryHooks {
  // Separate random stream: planting scenarios must not change the rest of the data.
  const rnd = createRandom(seed + 1);

  return {
    // Late suppliers: unreliable suppliers' POs due in the last week have not arrived yet.
    forceDelay: ({ supplier, expectedAt }) => {
      const daysBeforeToday = daysBetween(expectedAt, businessDate);
      if (supplier.onTimeRate >= UNRELIABLE_ON_TIME_RATE) return undefined;
      if (daysBeforeToday < 1 || daysBeforeToday > LATE_WINDOW_DAYS) return undefined;
      // Arrives 4–18 days after today.
      return daysBeforeToday + rnd.int(4, 18);
    },
  };
}
