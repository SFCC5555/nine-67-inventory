// Safety stock: extra units kept for weeks that sell more than forecast, sized to a target service level.

/**
 * z-score for a service level (share of order cycles without a stock-out), e.g. 0.95 → 1.645.
 * Inverse of the normal distribution, Acklam's rational approximation (error < 1e-8 in the range we use).
 */
export function zForServiceLevel(serviceLevel: number): number {
  if (!(serviceLevel > 0.5 && serviceLevel < 1)) throw new Error("service level must be between 0.5 and 1");
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (serviceLevel <= 1 - low) {
    const q = serviceLevel - 0.5;
    const r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - serviceLevel));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

/**
 * z × weekly swing × √(lead time in weeks). Uncertainty grows with the square root of time: good and bad weeks
 * partly cancel out, so 4 weeks of lead time need 2× (not 4×) one week's buffer.
 */
export function safetyStock(serviceLevel: number, weeklyStdDev: number, leadTimeDays: number): number {
  return zForServiceLevel(serviceLevel) * weeklyStdDev * Math.sqrt(leadTimeDays / 7);
}
