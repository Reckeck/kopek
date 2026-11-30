/**
 * Personal taxes in the mock (redesign v3.5, ADR 07, v35-q7): `crates/usecases/src/usecases/taxes/personal.rs`. The
 * foreign accounts' movement is counted as in the core; the mock closes no trades, so the crypto gain is empty.
 */

import { txLegs, txMeta } from '@/shared/lib/transactions'

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockStores, mockTransactions } from '../demo'
import { mockTaxes, taxSettingsView } from './settings'

export function foreignAccounts(year: number, to: string): ForeignAccountYear[] {
  const home = mockTaxes.settings.country.toUpperCase()
  const foreign = mockStores.filter((store) => store.country && store.country.toUpperCase() !== home)
  const rows = new Map<string, { start: number; incoming: number; outgoing: number }>()
  for (const tx of mockTransactions) {
    const date = txMeta(tx).timestamp.slice(0, 10)
    for (const leg of txLegs(tx)) {
      if (!foreign.some((store) => store.id === leg.store_id)) continue
      const key = `${leg.store_id}\u0000${leg.asset.symbol.toUpperCase()}`
      const row = rows.get(key) ?? { start: 0, incoming: 0, outgoing: 0 }
      const amount = Number(leg.amount)
      if (Number(date.slice(0, 4)) < year) row.start += amount
      else if (date.startsWith(String(year)) && date <= to) {
        if (amount > 0) row.incoming += amount
        else row.outgoing += amount
      }
      rows.set(key, row)
    }
  }
  return [...rows.entries()]
    .filter(([, row]) => row.start || row.incoming || row.outgoing)
    .map(([key, row]) => {
      const [storeId, asset] = key.split('\u0000')
      const store = foreign.find((entry) => entry.id === storeId)
      return {
        store_id: storeId,
        name: store?.name ?? '',
        country: store?.country ?? '',
        asset,
        start: String(row.start),
        incoming: String(row.incoming),
        outgoing: String(row.outgoing),
        end: String(row.start + row.incoming + row.outgoing),
      }
    })
}

export const personalTaxCommands: MockCommands = {
  get_personal_taxes: ({ args }) => {
    const year = Number(args?.year ?? new Date().getFullYear())
    const today = new Date().toISOString().slice(0, 10)
    const end = `${year}-12-31`
    const due = taxSettingsView(mockTaxes.settings, year).values.foreign_report_due
    const rate = mockTaxes.settings.personal.crypto_rate
    return resolve({
      year,
      currency: 'rub',
      crypto: { trades: 0, profit: '0', loss: '0', gain: '0', ...(rate ? { rate, tax: '0' } : {}) },
      foreign: foreignAccounts(year, end < today ? end : today),
      foreign_due: `${due.next_year ? year + 1 : year}-${String(due.month).padStart(2, '0')}-${String(due.day).padStart(2, '0')}`,
    } satisfies PersonalTaxView)
  },
}
