/**
 * «Отчёты → Категории» (budget rework W6, chart Q6): what grows over time. Per top-level spending category the months
 * of the report, how it moves — the slope of a line through the last six finished months as a percent of their median
 * a month, «разово» when one month holds over half of the sum — and the shown month against the usual one.
 */

/** Finished months the trend and the usual month look back over (D11). */
export const TREND_MONTHS = 6
/** Fewer months than this give no trend. */
export const MIN_TREND_MONTHS = 3
/** A slope under this share of the median a month reads as level. */
export const FLAT_PCT = 3

export type TrendKind = 'up' | 'down' | 'flat' | 'one_off' | 'none'

export interface Trend {
  kind: TrendKind
  /** Percent of the median a month, signed; only for `up` and `down`. */
  pct: number | null
}

export function median(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** The slope of the least-squares line through the values, per step. */
function slope(values: readonly number[]): number {
  const count = values.length
  const meanX = (count - 1) / 2
  const meanY = values.reduce((sum, value) => sum + value, 0) / count
  let over = 0
  let under = 0
  values.forEach((value, index) => {
    over += (index - meanX) * (value - meanY)
    under += (index - meanX) ** 2
  })
  return under ? over / under : 0
}

/** How a category moves over its finished months (oldest first). */
export function trendOf(months: readonly number[]): Trend {
  const base = months.slice(-TREND_MONTHS)
  const sum = base.reduce((total, value) => total + value, 0)
  if (base.length < MIN_TREND_MONTHS || sum <= 0) return { kind: 'none', pct: null }
  if (Math.max(...base) > sum / 2) return { kind: 'one_off', pct: null }
  const level = median(base) || sum / base.length
  const pct = (slope(base) / level) * 100
  if (Math.abs(pct) < FLAT_PCT) return { kind: 'flat', pct: null }
  return { kind: pct > 0 ? 'up' : 'down', pct }
}

export interface CategoryTrend {
  key: string
  group: 'fixed' | 'daily'
  /** Spending per month from the first month with data, the shown month last. */
  cells: number[]
  /** The shown month. */
  current: number
  /** The month before it; `null` when the report has none. */
  previous: number | null
  /** The median of the last six months before the shown one; `null` with fewer than two. */
  usual: number | null
  trend: Trend
}

const ORDER: Record<TrendKind, number> = { up: 0, flat: 1, down: 2, one_off: 3, none: 4 }

/**
 * The trend table: top-level categories of the mandatory and flexible groups that had spending — the growing ones
 * first, then the level and the falling ones (the bigger first), then the one-offs. The months before the first one with any spending are not history and are cut off.
 */
export function categoryTrends(report: CategoriesReport | null | undefined): CategoryTrend[] {
  if (!report) return []
  const rows = report.groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows.map((row) => ({ row, group: block.group as 'fixed' | 'daily' })))
    .filter(({ row }) => !row.parent && Number(row.total) > 0)
  const length = report.meta.months.length
  const first = Array.from({ length }, (_unused, index) => index).find((index) =>
    rows.some(({ row }) => Number(row.cells[index] ?? 0) > 0),
  )
  if (first === undefined) return []
  return rows
    .map(({ row, group }): CategoryTrend => {
      const cells = row.cells.slice(first).map(Number)
      const before = cells.slice(0, -1)
      const base = before.slice(-TREND_MONTHS)
      return {
        key: row.key,
        group,
        cells,
        current: cells.at(-1) ?? 0,
        previous: before.at(-1) ?? null,
        usual: base.length >= 2 ? median(base) : null,
        trend: trendOf(before),
      }
    })
    .sort(
      (left, right) =>
        ORDER[left.trend.kind] - ORDER[right.trend.kind] ||
        Math.abs(right.trend.pct ?? 0) - Math.abs(left.trend.pct ?? 0) ||
        (right.usual ?? right.current) - (left.usual ?? left.current),
    )
}
