import { decimalCmp } from '@/shared/lib/decimal'

/**
 * What the cost block of a card can say about a payment with a price (card-fx D6): `measured` (a loss figure), `gain`
 * (the card beat the market), `estimated` (the charge is our proposal: no loss figure), `no-rate` (no market rate of
 * the day: the price, the charge and the card's own rate only).
 */
export type CostState = 'measured' | 'gain' | 'estimated' | 'no-rate'

export function costState(cost: PaymentCost): CostState {
  if (cost.estimated) return 'estimated'
  if (!cost.loss || cost.market === undefined) return 'no-rate'
  return decimalCmp(cost.loss.total.paid, '0') === -1 ? 'gain' : 'measured'
}

/** The loss splits into the recorded fee and the card's rate; both lines show only when both are there. */
export function splitsLoss(cost: PaymentCost): boolean {
  const { loss } = cost
  return Boolean(loss && decimalCmp(loss.fee.paid, '0') === 1 && decimalCmp(loss.rate.paid, '0') !== 0)
}

/** A figure without its minus: a gain is read as «Выгода» with a positive sum. */
export const unsigned = (amount: string): string => amount.replace(/^-/, '')
