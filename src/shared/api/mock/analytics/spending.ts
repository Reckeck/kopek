/** The dashboard «Траты» widget for `pnpm dev`: everyday spending by day, no plan base. */

import { flowInWindow, flows, money } from './flows'
import type { AnalyticsMockContext } from './flows'
import type { MockBasis } from '../period'

const DAY_MS = 86_400_000
const PERIOD_MONTHS: Record<DashPeriod, number> = { month: 1, quarter: 3, year: 12 }

const isoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const compare = (value: number, base: number): Comparison => ({
  value: money(value),
  base: money(base),
  base_kind: 'prev_period',
})

/** Like `spending_overview_by`: the period figures read by `basis`; the last seven days always by the money date (R3). */
export function mockSpendingOverview(
  period: DashPeriod,
  ctx: AnalyticsMockContext,
  basis: MockBasis = 'period',
): SpendingOverview {
  const now = new Date()
  const today = isoDate(now)
  const span = PERIOD_MONTHS[period]
  const firstMonth =
    period === 'year' ? 0 : period === 'quarter' ? now.getMonth() - (now.getMonth() % 3) : now.getMonth()
  const start = isoDate(new Date(now.getFullYear(), firstMonth, 1))
  const prevStart = isoDate(new Date(now.getFullYear(), firstMonth - span, 1))
  const prevEnd = isoDate(new Date(now.getFullYear(), now.getMonth() - span, now.getDate()))
  const spendingOf = (reading: MockBasis) => flows(ctx, reading).filter((flow) => !flow.incoming)
  const spending = spendingOf(basis)
  const byDate = basis === 'money_date' ? spending : spendingOf('money_date')
  const sumOf =
    (list: typeof spending) =>
    (from: string, to: string, onlyDaily = false) =>
      list
        .filter((flow) => flowInWindow(flow, from, to) && (!onlyDaily || flow.group !== 'fixed'))
        .reduce((total, flow) => total + flow.value, 0)
  const sum = sumOf(spending)
  const sumByDate = sumOf(byDate)
  /** The series is by the day paid: a period flow paid outside the window has no slot in it (as the core). */
  const paidSum = (from: string, to: string) =>
    spending.filter((flow) => flow.date >= from && flow.date <= to).reduce((total, flow) => total + flow.value, 0)
  const dayOffset = (offset: number) => isoDate(new Date(now.getTime() - offset * DAY_MS))
  const allowance = 100
  const week = Array.from({ length: 7 }, (_unused, index): SpendingDay => {
    const date = dayOffset(6 - index)
    const daily = sumByDate(date, date, true)
    return { date, daily: money(daily), over: daily > allowance }
  })
  const series: Amount[] = []
  if (period === 'year') {
    for (let month = 0; month <= now.getMonth(); month++)
      series.push(
        money(
          paidSum(isoDate(new Date(now.getFullYear(), month, 1)), isoDate(new Date(now.getFullYear(), month + 1, 0))),
        ),
      )
  } else {
    const step = period === 'month' ? 1 : 7
    for (
      let cursor = new Date(`${start}T12:00`);
      isoDate(cursor) <= today;
      cursor = new Date(cursor.getTime() + step * DAY_MS)
    )
      series.push(money(paidSum(isoDate(cursor), isoDate(new Date(cursor.getTime() + (step - 1) * DAY_MS)))))
  }
  return {
    currency: ctx.currency,
    period,
    start,
    spent: compare(sum(start, today), sum(prevStart, prevEnd)),
    daily: compare(sum(start, today, true), sum(prevStart, prevEnd, true)),
    series,
    week,
    week_total: compare(sumByDate(dayOffset(6), today, true), sumByDate(dayOffset(13), dayOffset(7), true)),
    allowance: String(allowance),
  }
}
