/** The mock's `get_store_history`: like the core, the account's running value from its first operation on (Q97). */

import { txLegs, txMeta } from '@/shared/lib/transactions'

import { mockFilterTxs } from './demo'
import { mockHistory } from './market'
import { priceOf } from './prices'
import { mockSubtreeIds } from './tree'

/**
 * One point per operation of the account and its sub-accounts, oldest first, so a backdated opening starts the series
 * on its day. A leg in the asked `currency` counts at its amount, any other at its USD price. No operations — the demo
 * series.
 */
export function mockStoreHistory(storeId: string, currency: string | null): HistoryPoint[] {
  const ids = [storeId, ...mockSubtreeIds(storeId)]
  const txs = [...mockFilterTxs(ids)].reverse()
  if (txs.length === 0) return mockHistory
  const code = (currency ?? '').trim().toUpperCase()
  let value = 0
  return txs.map((tx) => {
    for (const leg of txLegs(tx).filter((entry) => ids.includes(entry.store_id))) {
      const own = code !== '' && leg.asset.chain === 'fiat' && leg.asset.symbol.toUpperCase() === code
      value += Number(leg.amount) * (own ? 1 : Number(leg.price_usd) || priceOf(leg.asset.symbol) || 1)
    }
    const ts = txMeta(tx).timestamp
    return { ts, ts_ms: BigInt(new Date(ts).getTime()), value_usd: String(value), value_base: String(value) }
  })
}
