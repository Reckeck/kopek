/** The Budget page's one read (`get_budget_overview`) over the mock ledger, shaped like `budget_overview.rs`. */

import type { MockBasis } from '../period'
import { mockCalendar } from './entry'
import { flows, money } from './flows'
import type { AnalyticsMockContext, MockFlow } from './flows'
import { whereReport } from './where'

const MONTHS = 6
const AVERAGE_MONTHS = 3

export const monthKeyOf = (year: number, monthIndex: number) => {
  const date = new Date(year, monthIndex, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

interface Folded {
  totals: { income: number; fixed: number; flexible: number; putAside: number }[]
  categories: Map<string, { months: number[]; parts: Map<string, number> }>
}

function fold(list: MockFlow[], keys: string[]): Folded {
  const folded: Folded = {
    totals: keys.map(() => ({ income: 0, fixed: 0, flexible: 0, putAside: 0 })),
    categories: new Map(),
  }
  for (const flow of list) {
    const slot = keys.indexOf(flow.month)
    if (slot < 0) continue
    const totals = folded.totals[slot]
    if (flow.incoming) {
      if (flow.group === 'income') totals.income += flow.value
    } else if (flow.group === 'fixed') totals.fixed += flow.value
    else if (flow.group === 'savings') totals.putAside += flow.value
    else if (flow.group === 'daily') {
      totals.flexible += flow.value
      const root = flow.roots[0] ?? ''
      const entry = folded.categories.get(root) ?? { months: keys.map(() => 0), parts: new Map<string, number>() }
      entry.months[slot] += flow.value
      if (slot === keys.length - 1) entry.parts.set(flow.key, (entry.parts.get(flow.key) ?? 0) + flow.value)
      folded.categories.set(root, entry)
    }
  }
  return folded
}

/** `limits`: the month limit of a category in the flows' currency, by category key. */
export function mockBudgetOverview(
  month: string,
  basis: MockBasis,
  ctx: AnalyticsMockContext,
  limits: ReadonlyMap<string, number> = new Map(),
): BudgetOverview {
  const [year, monthNumber] = month.split('-').map(Number)
  const keys = Array.from({ length: MONTHS }, (_unused, slot) =>
    monthKeyOf(year, monthNumber - 1 - (MONTHS - 1 - slot)),
  )
  const folded = fold(flows(ctx, basis), keys)
  const last = MONTHS - 1
  const shown = folded.totals[last]
  const now = new Date()
  const running = monthKeyOf(now.getFullYear(), now.getMonth()) === month
  const total = new Date(year, monthNumber, 0).getDate()
  const elapsed = running ? now.getDate() : month < monthKeyOf(now.getFullYear(), now.getMonth()) ? total : 0
  const linear = (spent: number) => (elapsed > 0 && elapsed < total ? (spent / elapsed) * total : spent)
  const nameOf = (key: string) => ctx.categories.find((entry) => entry.key === key)?.name ?? key

  const categories = [...folded.categories.entries()]
    .map(([key, entry]) => {
      const spent = entry.months[last]
      const forecast = linear(spent)
      const parts = [...entry.parts.entries()]
      const subcategories =
        parts.length > 0 && parts.every(([part]) => part === key)
          ? []
          : parts
              .map(([id, value]) => ({ id, name: nameOf(id), spent: money(value) }))
              .sort((left, right) => Number(right.spent) - Number(left.spent))
      const usual = entry.months.slice(last - AVERAGE_MONTHS, last).reduce((sum, value) => sum + value, 0)
      return {
        category_id: key,
        name: nameOf(key),
        spent: money(spent),
        limit: limits.has(key) ? money(limits.get(key) ?? 0) : null,
        avg3: money(usual / AVERAGE_MONTHS),
        months: [...entry.months.slice(0, last), forecast].map(money),
        forecast: money(forecast),
        subcategories,
      }
    })
    .sort((left, right) => Number(right.spent) - Number(left.spent))

  const calendar = mockCalendar(month, ctx)
  const today = calendar.days[Math.min(Math.max(elapsed, 1), calendar.days.length) - 1]
  const left = today?.left ?? null
  const spentSoFar = calendar.budget !== null && left !== null ? Number(calendar.budget) - Number(left) : null
  const ahead = total - elapsed
  const rate = spentSoFar !== null && elapsed > 0 ? spentSoFar / elapsed : null
  const spent = shown.fixed + shown.flexible
  const flexibleForecast = categories.reduce((sum, row) => sum + Number(row.forecast), 0)
  const upcoming = calendar.upcoming.filter((item) => item.amount !== null && Number(item.amount) < 0)
  const hero: BudgetHero = {
    left,
    per_day: today?.per_day_left ?? (left === null ? null : '0'),
    plan_left_today: calendar.budget === null ? null : money((Number(calendar.budget) * ahead) / total),
    forecast_end: left === null ? null : money(Number(left) - (rate ?? 0) * ahead),
    income: money(shown.income),
    spent: money(spent),
    spent_fixed: money(shown.fixed),
    spent_flexible: money(shown.flexible),
    put_aside: money(shown.putAside),
    savings_rate_pct: shown.income > 0 ? money(((shown.income - spent) / shown.income) * 100) : '0',
    savings_target_pct: '10',
    days_to_payday: running ? Math.max(1, 28 - now.getDate()) : null,
    upcoming: {
      count: upcoming.length,
      amount: money(upcoming.reduce((sum, item) => sum + Math.abs(Number(item.amount)), 0)),
    },
  }
  const detail = whereReport(ctx, [month], { basis } as ReportFilter)
  const rowOf = (kind: WhereKind) => Number(detail.rows.find((row) => row.kind === kind)?.value ?? 0)
  const [invested, lent, losses] = [rowOf('invested'), rowOf('lent'), rowOf('losses')]
  const scheduledDays = new Set(upcoming.map((item) => Number(item.date.slice(8, 10))))
  return {
    currency: calendar.currency,
    month,
    hero,
    burn: calendar.days.flatMap((day, index) =>
      !day.forecast && day.left !== null ? [{ day: index + 1, left: day.left }] : [],
    ),
    categories,
    structure: folded.totals.map((row, slot) => ({
      month: keys[slot],
      fixed: money(row.fixed),
      flexible: money(row.flexible),
      put_aside: money(row.putAside),
      income: money(row.income),
      flexible_forecast: slot === last ? money(flexibleForecast) : null,
    })),
    days: calendar.days.map((day, index) => ({
      day: index + 1,
      spent: day.spent,
      scheduled: scheduledDays.has(index + 1) || Number(day.spent) > Number(day.daily),
    })),
    where: {
      income: money(shown.income),
      rows: [
        { kind: 'spent', value: money(spent) },
        { kind: 'put_aside', value: money(shown.putAside) },
        { kind: 'invested', value: money(invested) },
        { kind: 'lent', value: money(lent) },
        { kind: 'exchange_losses', value: money(losses) },
        { kind: 'left', value: money(shown.income - spent - shown.putAside - invested - lent - losses) },
      ],
    },
  }
}
