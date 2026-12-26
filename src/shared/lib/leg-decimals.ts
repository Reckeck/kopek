/**
 * The one precision rule of an operation's sum, in a row and in a day or month header alike: a whole sum reads without
 * a fraction (`−3 420 ₽`), any other keeps its own places (`157,50 $`, `0,0003 BTC`), so a header never rounds what its
 * rows show. `undefined` leaves the places to the currency.
 */
export function legDecimals(amount: string | number): number | undefined {
  const numeric = Number(amount)
  return Math.abs(numeric - Math.round(numeric)) < 1e-9 ? 0 : undefined
}
