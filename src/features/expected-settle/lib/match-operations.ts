import { txId, txMeta } from '@/shared/lib/transactions'

/** v34-q5: an operation matches an item when it is within 2 % of the sum… */
export const MATCH_TOLERANCE = 0.02
/** …and its day is inside the window, give or take 3 days (as the core's `match_expected`). */
export const MATCH_DAYS = 3

const DAY_MS = 86_400_000

/** What reaches `storeId`: an income to it or a transfer into it, with the amount and asset that arrive. */
function arrival(tx: Transaction, storeId: string): { amount: number; symbol: string } | null {
  if ('topup' in tx && tx.topup.store_id === storeId)
    return { amount: Number(tx.topup.amount), symbol: tx.topup.asset.symbol }
  if ('transfer' in tx) {
    const to = tx.transfer.to
    if (to && 'store' in to && to.store === storeId)
      return { amount: Number(tx.transfer.amount), symbol: tx.transfer.asset.symbol }
  }
  return null
}

/**
 * «Пришло»: the operations already booked that may be this item's arrival (v34-q5) — into its account, in its asset,
 * within ±2 % and the window ±3 days — the closest sum first. Linking one books nothing new.
 */
export function matchingOperations(item: ExpectedView, txs: readonly Transaction[]): Transaction[] {
  const target = Number(item.amount)
  const from = Date.parse(item.earliest) - MATCH_DAYS * DAY_MS
  const to = Date.parse(item.latest) + (MATCH_DAYS + 1) * DAY_MS
  const gap = (tx: Transaction) => Math.abs((arrival(tx, item.to_store_id)?.amount ?? 0) - target)
  return txs
    .filter((tx) => {
      const reached = arrival(tx, item.to_store_id)
      const at = Date.parse(txMeta(tx).timestamp)
      return (
        reached !== null &&
        reached.symbol === item.asset.symbol &&
        Math.abs(reached.amount - target) <= target * MATCH_TOLERANCE &&
        at >= from &&
        at < to
      )
    })
    .sort((left, right) => gap(left) - gap(right) || txId(left).localeCompare(txId(right)))
}
