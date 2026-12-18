/** The capital change over a period (`get_capital_change`) from the mock ledger's balances at today's prices. */

import { money } from './flows'
import type { AnalyticsMockContext } from './flows'
import { ledgerWorth } from './worth-split'

const capitalAt = (ctx: AnalyticsMockContext, month: string | null) => {
  const worth = ledgerWorth(ctx, month)
  return worth.financial + worth.non_financial - Math.max(0, worth.liabilities)
}

const previousMonth = (day: string) => {
  const date = new Date(`${day.slice(0, 7)}-01T12:00`)
  date.setMonth(date.getMonth() - 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

const todayKey = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** `from`/`to`: `YYYY-MM-DD`; the capital is read at month granularity, a period running to this month ends today. */
export function mockCapitalChange(from: string, to: string, ctx: AnalyticsMockContext): CapitalChange {
  const atStart = capitalAt(ctx, previousMonth(from))
  const atEnd = capitalAt(ctx, to.slice(0, 7) >= todayKey() ? null : to.slice(0, 7))
  return {
    currency: ctx.currency,
    at_start: money(atStart),
    at_end: money(atEnd),
    change: money(atEnd - atStart),
    change_pct: atStart === 0 ? null : money(((atEnd - atStart) / Math.abs(atStart)) * 100),
  }
}
