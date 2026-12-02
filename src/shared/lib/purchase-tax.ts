import { decimalAdd, decimalCmp, decimalShare, decimalSub } from './decimal'

/**
 * The taxes a purchase receipt shows (receipt-tax-cashback M3) as decimal strings: percent ⇄ amount, live in the form.
 * The backend validates and stores the amounts; this only helps typing. Mirrors `kopek-money::purchase_tax`.
 */
const HUNDRED = '100'
const PERCENT_PLACES = 2

export interface PercentLine {
  percent: string
  basis: TaxBasis
}

/** Rounding of a tax amount: two places for a fiat currency, eight otherwise (as `AssetRef::minor_places`). */
export function taxPlaces(fiat: boolean): number {
  return fiat ? 2 : 8
}

/**
 * The amount of every line for a receipt of `total` (taxes on top included). `included`: `total × p ÷ (100 + p)`.
 * `on_top`: `total × p ÷ (100 + Σ on-top percents)`, the share of the pre-tax subtotal, additive. `null` where a
 * percent is not a number.
 */
export function amountsFromPercents(total: string, lines: PercentLine[], places: number): (string | null)[] {
  let onTopSum: string | null = '0'
  for (const line of lines) if (line.basis === 'on_top') onTopSum = onTopSum && decimalAdd(onTopSum, line.percent)
  return lines.map((line) => {
    const divisor = line.basis === 'on_top' ? onTopSum : line.percent
    const whole = divisor && decimalAdd(HUNDRED, divisor)
    return whole ? decimalShare(total, line.percent, whole, places) : null
  })
}

/**
 * The percent that gives `amount` on `total`: the share of the price without this tax (for a tax on top, without the
 * taxes on top as well, `otherOnTop` being the amounts of the other on-top lines). `null` while it is not computable.
 */
export function percentFromAmount(total: string, amount: string, basis: TaxBasis, otherOnTop: string[]): string | null {
  let taxed: string | null = amount
  if (basis === 'on_top') for (const other of otherOnTop) taxed = taxed && decimalAdd(taxed, other)
  const base = taxed && decimalSub(total, taxed)
  return base ? decimalShare(amount, HUNDRED, base, PERCENT_PLACES) : null
}

/** `true` when the tax lines fit the receipt total (V18 sum rule); an unreadable amount does not fit. */
export function taxesFitTotal(total: string, amounts: string[]): boolean {
  let sum: string | null = '0'
  for (const amount of amounts) sum = sum && decimalAdd(sum, amount)
  return sum !== null && decimalCmp(sum, total) !== 1 && decimalCmp(sum, total) !== null
}
