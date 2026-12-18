/** Spending by account (`get_spending_by_account`) over the mock ledger, shaped like `spending_by_account.rs`. */

import type { MockBasis } from '../period'
import { flows, money, monthsOf } from './flows'
import type { AnalyticsMockContext } from './flows'

interface Totals {
  mandatory: number
  flexible: number
  native: Map<string, number>
}

/** Mandatory plus flexible spending of each wallet over the `from..to` months (`YYYY-MM`), the biggest first. */
export function mockSpendingByAccount(
  from: string,
  to: string,
  basis: MockBasis,
  ctx: AnalyticsMockContext,
): SpendingByAccount {
  const months = new Set(monthsOf({ from, to } as ReportFilter, 'cashflow'))
  const byStore = new Map<string, Totals>()
  let skipped = 0
  for (const flow of flows(ctx, basis)) {
    if (flow.incoming || !months.has(flow.month) || !flow.storeId) continue
    if (flow.group !== 'fixed' && flow.group !== 'daily') continue
    if (flow.unpriced) {
      skipped += 1
      continue
    }
    const totals = byStore.get(flow.storeId) ?? { mandatory: 0, flexible: 0, native: new Map<string, number>() }
    if (flow.group === 'fixed') totals.mandatory += flow.value
    else totals.flexible += flow.value
    const currency = flow.native?.currency ?? ctx.currency.toUpperCase()
    totals.native.set(currency, (totals.native.get(currency) ?? 0) + (flow.native?.amount ?? flow.value))
    byStore.set(flow.storeId, totals)
  }
  const rows = [...byStore.entries()]
    .map(([storeId, totals]) => ({
      store_id: storeId,
      name: ctx.stores.find((store) => store.id === storeId)?.name ?? storeId,
      base: money(totals.mandatory + totals.flexible),
      native: [...totals.native.entries()].map(([currency, amount]) => ({ currency, amount: money(amount) })),
      mandatory: money(totals.mandatory),
      flexible: money(totals.flexible),
    }))
    .sort((left, right) => Number(right.base) - Number(left.base) || left.store_id.localeCompare(right.store_id))
  return { currency: ctx.currency, rows, skipped_no_rate: skipped }
}
