/**
 * The categories report over the mock flows, by the counting rule of subcategories (spec «Subcategories»): an operation
 * counts once in every category it carries and once in each of their parents; a parent's row is followed by its
 * subcategories' rows; block totals are distinct operations.
 */

import { childKeys } from '../category-count'
import { flows, meta, money } from './flows'
import type { AnalyticsMockContext, MockFlow } from './flows'

const REPORT_GROUPS: CategoryGroup[] = ['income', 'fixed', 'daily', 'savings']
const TOP_ROWS = 5
/** Sums are rounded to cents; a difference under this is not an overlap. */
const EPSILON = 0.005

/** `YYYY-MM` moved by `by` months. */
function shiftMonth(month: string, by: number) {
  const [year, index] = month.split('-').map(Number)
  const at = new Date(Date.UTC(year, index - 1 + by, 1))
  return at.toISOString().slice(0, 7)
}

const sumOf = (list: readonly MockFlow[]) => list.reduce((sum, flow) => sum + flow.value, 0)

export function categories(ctx: AnalyticsMockContext, months: string[], filter: ReportFilter): CategoriesReport {
  const every = flows(ctx, filter.basis ?? 'period')
  const all = every.filter((flow) => months.includes(flow.month))
  // The previous period of the same length, for `delta_pct` (as the core does).
  const before = new Set(months.map((month) => shiftMonth(month, -months.length)))
  const groupOf = (key: string): CategoryGroup => ctx.categories.find((entry) => entry.key === key)?.group ?? 'daily'
  const parentOf = (key: string) => ctx.categories.find((entry) => entry.key === key)?.parent ?? null
  /** The flows that count in `key`; `''` — the flows without a category. */
  const counting = (list: readonly MockFlow[], key: string) =>
    list.filter((flow) => (key === '' ? flow.carried.length === 0 : flow.counted.includes(key)))

  const groups: CategoryGroupBlock[] = []
  for (const group of REPORT_GROUPS) {
    const keysOf = (flow: MockFlow) => (flow.carried.length ? flow.counted : [''])
    const inGroup = all.filter((flow) => keysOf(flow).some((key) => groupOf(key) === group))
    if (!inGroup.length) continue
    const keys = [...new Set(inGroup.flatMap(keysOf).filter((key) => groupOf(key) === group))]
    const rowOf = (key: string): CategoryRow => {
      const own = counting(all, key)
      const cells = months.map((month) => sumOf(own.filter((flow) => flow.month === month)))
      const total = cells.reduce((sum, cell) => sum + cell, 0)
      const previous = sumOf(counting(every, key).filter((flow) => before.has(flow.month)))
      const parent = parentOf(key)
      const children = childKeys(key, ctx.categories)
      const out: CategoryRow = {
        key,
        ...(parent ? { parent } : {}),
        group,
        cells: cells.map(money),
        total: money(total),
        average: money(total / months.length),
        share: '0',
        delta_pct: previous ? (Math.round(((total - previous) / previous) * 1000) / 10).toFixed(1) : null,
        unpriced: own.filter((flow) => flow.unpriced).length,
      }
      if (!children.length || parent) return out
      const direct = own.filter((flow) => !flow.carried.some((each) => children.includes(each)))
      const overlap = own.some((flow) => flow.carried.filter((each) => children.includes(each)).length > 1)
      return { ...out, direct: money(sumOf(direct)), ...(overlap ? { children_overlap: true } : {}) }
    }
    const rows = keys.map(rowOf)
    const byTotal = (left: CategoryRow, right: CategoryRow) => Number(right.total) - Number(left.total)
    const tops = rows.filter((row) => !row.parent || !keys.includes(row.parent)).sort(byTotal)
    const ordered = tops.flatMap((top) => [top, ...rows.filter((row) => row.parent === top.key).sort(byTotal)])
    const totals = months.map((month) => sumOf(inGroup.filter((flow) => flow.month === month)))
    const total = totals.reduce((sum, cell) => sum + cell, 0)
    for (const row of ordered) row.share = money(total ? (Number(row.total) / total) * 100 : 0)
    const topSum = tops.reduce((sum, row) => sum + Number(row.total), 0)
    groups.push({
      group,
      rows: ordered,
      totals: totals.map(money),
      total: money(total),
      ...(topSum > total + EPSILON ? { overlap: true } : {}),
    })
  }
  const top = groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows.filter((row) => !row.parent))
    .sort((left, right) => Number(right.total) - Number(left.total))
    .slice(0, TOP_ROWS)
  const missing = all.filter(
    (flow) => flow.unpriced && !flow.incoming && (flow.group === 'fixed' || flow.group === 'daily'),
  )
  const unpriced: UnpricedSpending = {
    count: missing.length,
    days: [...new Set(missing.map((flow) => flow.date))].sort(),
    currencies: [...new Set(missing.map((flow) => flow.unpriced ?? ''))].sort(),
  }
  return { meta: meta(ctx, months, filter), groups, top, unpriced }
}
