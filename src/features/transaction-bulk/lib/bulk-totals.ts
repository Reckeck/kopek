import { txKind } from '@/shared/lib/transactions'

/**
 * What the picked operations add up to in the base currency: the sum of their days' nets
 * (`groupByDay`), so a pick reads the same as the day headers it came from.
 */
export function bulkNet(days: readonly { totalBase: number; partial: boolean }[]): {
  amount: number
  partial: boolean
} {
  let amount = 0
  let partial = false
  for (const day of days) {
    amount += day.totalBase
    partial ||= day.partial
  }
  return { amount, partial }
}

/** Only a payment or a top-up has one wallet to move to: a transfer or an exchange has two. */
export function movable(tx: Transaction): boolean {
  const kind = txKind(tx)
  return kind === 'payment' || kind === 'topup'
}
