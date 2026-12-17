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

export type RoiAssumptions = {
  carryingCostRate: number;
  plannerHoursPerWeek: number;
  plannerHourlyCost: number;
  appCostPerYear: number;
};

type Simulated = { lostMargin: number; avgInventoryValue: number };
/** The part of the Analytics value the ROI needs (small enough to send to the browser for the live calculator). */
export type RoiBasis = {
  projection: { days: number; app: Simulated; spreadsheet: Simulated };
  backtest: { summary: { preventableMargin: number } };
};

/**
 * ROI for one year from the Analytics value. Headline (conservative): the projection vs the spreadsheet,
 * annualized. Upside: last year's preventable margin, as if every early-enough warning had been acted on.
 */
export function valueRoi(basis: RoiBasis, a: RoiAssumptions) {
  const { days, app, spreadsheet } = basis.projection;
  const marginProtectedPerYear = Math.max(0, spreadsheet.lostMargin - app.lostMargin) * (365 / days);
  const stockReduced = Math.max(0, spreadsheet.avgInventoryValue - app.avgInventoryValue);
  const carryingCostAvoidedPerYear = stockReduced * a.carryingCostRate;
  const base = { plannerHoursSavedPerWeek: a.plannerHoursPerWeek, plannerHourlyCost: a.plannerHourlyCost, appCostPerYear: a.appCostPerYear };
  return {
    marginProtectedPerYear,
    stockReduced,
    carryingCostAvoidedPerYear,
    headline: roi({ ...base, marginProtectedPerYear, carryingCostAvoidedPerYear }),
    upside: roi({ ...base, marginProtectedPerYear: basis.backtest.summary.preventableMargin, carryingCostAvoidedPerYear }),
  };
}
