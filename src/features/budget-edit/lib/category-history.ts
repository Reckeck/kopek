import { shiftMonth } from '@/shared/lib/period'

/** How many full months «в среднем за 3 месяца» looks back over. */
export const HISTORY_MONTHS = 3

/** What a category spent: the months before this one, their mean, the last of them and this month so far. */
export interface CategoryHistory {
  /** The mean of the `HISTORY_MONTHS` full months before this one. */
  average: number
  /** The month just before this one: «Как в октябре». */
  lastMonth: number
  /** This month so far: «в ноябре уже 9 800 ₽». */
  thisMonth: number
}

/** The categories report the history reads: the three full months before `month` and `month` itself. */
export function historyFilter(month: string, currency: string | null): ReportFilter {
  return {
    scope: { store_ids: [], include_children: true },
    from: shiftMonth(month, -HISTORY_MONTHS),
    to: month,
    year: null,
    currency,
    real_terms: false,
  }
}

/**
 * Every spending category of a categories report as its history, by key. The report's months run oldest first
 * and end with the running one; a category the report has no row for spent nothing.
 */
export function categoryHistories(report: CategoriesReport | null | undefined): Map<string, CategoryHistory> {
  const out = new Map<string, CategoryHistory>()
  if (!report) return out
  const count = report.meta.months.length
  if (count < 2) return out
  for (const group of report.groups) {
    if (group.group === 'income') continue
    for (const row of group.rows) {
      if (!row.key) continue
      const cells = row.cells.map(Number)
      const past = cells.slice(0, count - 1).slice(-HISTORY_MONTHS)
      out.set(row.key, {
        average: past.reduce((sum, value) => sum + value, 0) / HISTORY_MONTHS,
        lastMonth: past.at(-1) ?? 0,
        thisMonth: cells[count - 1] ?? 0,
      })
    }
  }
  return out
}

/** A sum a limit is set to from history: whole units, rounded up to the next hundred past a thousand (9 380 → 9 400). */
export function limitFromHistory(value: number): number {
  if (value <= 0) return 0
  const step = value >= 1_000 ? 100 : value >= 100 ? 10 : 1
  return Math.ceil(value / step) * step
}
