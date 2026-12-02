import { decimalAdd, decimalCmp, decimalShare, decimalSub } from './decimal'

/**
 * The tax withheld from an income (receipt-tax-cashback M4) as decimal strings, live in the form and in the card.
 * The booked amount is what arrived (net); gross and the rate are derived, never stored. Mirrors `kopek-money::withheld`.
 */
const HUNDRED = '100'
const RATE_PLACES = 2

/** The amount before the tax: what arrived plus what was withheld; `null` while either is not a number. */
export function grossOf(net: string, withheld: string): string | null {
  return decimalAdd(net, withheld)
}

/** The share of the gross the tax took, in whole percent; `null` when the gross is not positive. */
export function rateOf(net: string, withheld: string): string | null {
  const gross = grossOf(net, withheld)
  return gross === null ? null : decimalShare(withheld, HUNDRED, gross, RATE_PLACES)
}

/** What was withheld when the user typed the gross: `gross − net`; `null` when the gross is below what arrived. */
export function withheldFromGross(gross: string, net: string): string | null {
  const rest = decimalSub(gross, net)
  return rest !== null && decimalCmp(rest, '0') !== -1 ? rest : null
}
