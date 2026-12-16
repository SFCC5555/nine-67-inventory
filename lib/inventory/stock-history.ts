// Daily stock is not stored, only today's. We rebuild it backwards from what we do know:
// yesterday's closing stock = today's closing stock + today's sales − today's receipts.

/**
 * Closing stock for each history day (oldest first). `onHandNow` is the stock at the end of the last day.
 * Imported data can be slightly inconsistent, so values are floored at zero.
 */
export function rebuildClosingStock(onHandNow: number, sales: number[], receipts: number[]): number[] {
  if (sales.length !== receipts.length) throw new Error("sales and receipts must cover the same days");
  const closing = new Array<number>(sales.length);
  let stock = onHandNow;
  for (let i = sales.length - 1; i >= 0; i--) {
    closing[i] = Math.max(0, stock);
    stock = stock + sales[i] - receipts[i];
  }
  return closing;
}

/**
 * A day is "censored" when the product ran out: it sold everything it had, so true demand may have been higher.
 * Only days that ended with stock show real demand.
 */
export const endedInStock = (closingStock: number[]) => closingStock.map((units) => units > 0);
