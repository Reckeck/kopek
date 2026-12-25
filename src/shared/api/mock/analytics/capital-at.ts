/** The capital by account at a date (`get_capital_at`): the mock ledger's legs up to that day, at today's prices. */

import { txLegs, txMeta } from '@/shared/lib/transactions'
import { money } from './flows'
import type { AnalyticsMockContext } from './flows'

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** `date`: `YYYY-MM-DD`; a day after today is today, whose figures are the live ones. */
export function mockCapitalAt(date: string, ctx: AnalyticsMockContext): CapitalAt {
  const today = dayKey(new Date())
  const day = date > today ? today : date
  const own = new Map<string, number>()
  const firstMove = new Map<string, string>()
  for (const tx of ctx.transactions) {
    const stamp = txMeta(tx).timestamp.slice(0, 10)
    for (const leg of txLegs(tx)) {
      if (leg.asset.contract?.startsWith('perp:')) continue
      const first = firstMove.get(leg.store_id)
      if (first === undefined || stamp < first) firstMove.set(leg.store_id, stamp)
      if (stamp > day) continue
      own.set(leg.store_id, (own.get(leg.store_id) ?? 0) + Number(leg.amount) * ctx.priceOf(leg.asset.symbol))
    }
  }
  const subtree = (id: string): number =>
    (own.get(id) ?? 0) +
    ctx.stores.filter((store) => store.parent_id === id).reduce((sum, child) => sum + subtree(child.id), 0)
  return {
    currency: ctx.currency,
    date: day,
    is_live: day === today,
    stores: ctx.stores.map((store) => ({
      store_id: store.id,
      own_base: money(own.get(store.id) ?? 0),
      subtree_base: money(subtree(store.id)),
      not_open_yet: (firstMove.get(store.id) ?? '') > day,
    })),
  }
}
