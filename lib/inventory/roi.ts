// ROI of the app for one year, from the backtest, the simulation and the assumptions in settings.

export type RoiInput = {
  /** Margin of last year's stock-outs that the app would have warned about early enough to prevent. */
  marginProtectedPerYear: number;
  /** Lower average stock value × carrying cost rate. */
  carryingCostAvoidedPerYear: number;
  plannerHoursSavedPerWeek: number;
  plannerHourlyCost: number;
  appCostPerYear: number;
};

export function roi(input: RoiInput) {
  const hoursSavedPerYear = input.plannerHoursSavedPerWeek * input.plannerHourlyCost * 52;
  const benefit = input.marginProtectedPerYear + input.carryingCostAvoidedPerYear + hoursSavedPerYear;
  const net = benefit - input.appCostPerYear;
  return {
    hoursSavedPerYear,
    benefit,
    net,
    /** 3 means every dollar spent returns 3 dollars on top of itself. */
    roi: input.appCostPerYear > 0 ? net / input.appCostPerYear : null,
    paybackMonths: benefit > 0 ? (input.appCostPerYear / benefit) * 12 : null,
  };
}
