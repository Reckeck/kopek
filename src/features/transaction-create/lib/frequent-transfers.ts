/** A pair of wallets money often moves between: «Тинькофф → Наличные» (board 532158). */
export interface TransferPair {
  from: string
  to: string
  count: number
}

/**
 * The wallet pairs of the recent transfers, the most frequent first (ties: the newer first, as the
 * list comes newest first). Only pairs of the wallets on offer (`wallets`) count; a contact side never.
 */
export function frequentTransfers(list: readonly Transaction[], wallets: readonly string[], limit = 3): TransferPair[] {
  const offered = new Set(wallets)
  const pairs = new Map<string, TransferPair>()
  for (const tx of list) {
    if (!('transfer' in tx)) continue
    const { from, to } = tx.transfer
    if (!('store' in from) || !('store' in to) || from.store === to.store) continue
    if (!offered.has(from.store) || !offered.has(to.store)) continue
    const key = `${from.store}>${to.store}`
    const pair = pairs.get(key) ?? { from: from.store, to: to.store, count: 0 }
    pair.count += 1
    pairs.set(key, pair)
  }
  // `sort` is stable: equal counts keep the order of first appearance, the newest first.
  return [...pairs.values()].sort((left, right) => right.count - left.count).slice(0, limit)
}
