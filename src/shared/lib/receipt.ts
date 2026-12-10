import { decimalShare, decimalSub } from './decimal'
import { dealRate, rateDeviation } from './exchange-rate'

/**
 * The receipt amount («по чеку», receipt-tax-cashback M1) as decimal strings. The paid amount stays the money fact;
 * the receipt only says what the card cost against the market rate of that day. Mirrors `kopek-money::receipt`.
 */
const PERCENT_PLACES = 1
const COST_PLACES = 2

/** What a payment counts for a report in `currency`: the receipt amount when it is in that currency, else `null`. */
export function receiptOverride(receipt: ReceiptAmount | null | undefined, currency: string): string | null {
  return receipt && receipt.currency.trim().toLowerCase() === currency.trim().toLowerCase() ? receipt.amount : null
}

/** Receipt currency per one unit of the paid asset; `null` until both amounts are positive. */
export function receiptEffectiveRate(paid: string, receiptAmount: string): string | null {
  return dealRate(receiptAmount, paid)
}

/**
 * How much dearer the card was than the market, in percent of what the price is worth there (`1.2`: 1.2 % worse): the
 * same percent as the loss of `get_payment_cost`, so the form and the operation card agree. `null` without a market.
 */
export function receiptSpread(effective: string, market: string | null): string | null {
  return market === null ? null : rateDeviation(market, effective)
}

/** The gap in the paid asset: `paid - receipt / market`; `null` without a market. */
export function receiptCostInPaid(paid: string, receiptAmount: string, market: string | null): string | null {
  const worth = market ? decimalShare(receiptAmount, '1', market, COST_PLACES + PERCENT_PLACES) : null
  return worth === null ? null : decimalSub(paid, worth)
}
