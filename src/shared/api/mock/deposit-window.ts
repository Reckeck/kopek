/**
 * Q99: a term deposit takes money in only until its top-up window closes (`DepositTerms::topup_until`, the check
 * `check_deposit_window` in `money::validate`): `topup_months` from «Открыт», `0` — only the opening day. Booked
 * interest and the opening balance pass; money going out is never limited. Same code and message as the core.
 */

import { txLegs, txMeta } from '@/shared/lib/transactions'
import { mockStore } from './tree'

const BOOKKEEPING = ['deposit_interest', 'opening_balance']
const pad = (value: number) => String(value).padStart(2, '0')

/** `day` (`YYYY-MM-DD`) `months` later, the 31st clamped to a shorter month like chrono's `checked_add_months`. */
function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const index = year * 12 + (month - 1) + months
  const nextYear = Math.floor(index / 12)
  const nextMonth = (index % 12) + 1
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  return `${nextYear}-${pad(nextMonth)}-${pad(Math.min(date, last))}`
}

/** The last day a store takes money in, or null without a window. */
export function mockTopupUntil(store: Store): string | null {
  const terms = store.deposit
  if (terms?.topup_months == null || !terms.opened_at) return null
  return addMonths(terms.opened_at, terms.topup_months)
}

export function mockCheckDepositWindow(tx: Transaction): void {
  const meta = txMeta(tx)
  if ('topup' in tx && meta.categories.some((key) => BOOKKEEPING.includes(key))) return
  for (const leg of txLegs(tx)) {
    if (leg.role !== 'principal' || !(Number(leg.amount) > 0)) continue
    const store = mockStore(leg.store_id)
    const until = store && mockTopupUntil(store)
    if (!store || !until) continue
    if ((leg.at ?? meta.timestamp).slice(0, 10) > until)
      throw { code: 'DEPOSIT_TOPUP_CLOSED', message: `the deposit takes top-ups only until ${until}: ${store.name}` }
  }
}
