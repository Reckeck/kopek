/**
 * Q61: a parent's own balance («Основной») switched off — `group_only`, the parent is only a group of its sub-accounts —
 * or back on, with the core's rules (`money::stores::check_group_only`, V17 in `money::validate`).
 */

import { txLegs } from '@/shared/lib/transactions'
import { resolve } from './core'
import type { MockCommands } from './core'
import { mockStores, mockTransactions } from './demo'
import { mockStore } from './tree'

/** What lies on the account itself, per asset symbol (its own legs, not its sub-accounts'). */
function mockOwnBalances(id: string): Map<string, number> {
  const totals = new Map<string, number>()
  for (const leg of mockTransactions.flatMap((tx) => txLegs(tx))) {
    if (leg.store_id !== id) continue
    totals.set(leg.asset.symbol, (totals.get(leg.asset.symbol) ?? 0) + Number(leg.amount))
  }
  return totals
}

export const groupOnlyCommands: MockCommands = {
  set_store_group_only: ({ args }) => {
    const id = String(args?.id ?? '')
    const on = Boolean(args?.groupOnly)
    const store = mockStore(id)
    if (!store) throw { code: 'MISSING', message: 'store' }
    if (on && !mockStores.some((child) => child.parent_id === id && !child.archived))
      throw { code: 'WALLET_NOT_APPLICABLE', message: 'this setting does not apply to this wallet' }
    if (on && [...mockOwnBalances(id).values()].some((total) => Math.abs(total) > 1e-9))
      throw { code: 'OWN_BALANCE_NOT_EMPTY', message: 'move the money on the account itself to a sub-account first' }
    store.group_only = on
    return resolve({ ...store })
  },
}
