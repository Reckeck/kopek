/**
 * «Что изменилось к …» of «Итоги» (budget v2, R5): the categories whose spending moved most between the period and the
 * one before it, joined on the category key from the two categories reports.
 */

/** How many categories the block lists. */
export const CHANGES_LIMIT = 5

/** A category's spending in the previous period (`was`) and in this one (`now`). */
export interface CategoryChange {
  key: string
  was: number
  now: number
  delta: number
  /** Percent of `was`, rounded; `null` when `was` is zero (nothing to compare with). */
  deltaPct: number | null
}

/** What each spending category (a top-level mandatory or everyday row) spent over the report, by category key. */
export function categoryTotals(report: CategoriesReport | null | undefined): Map<string, number> {
  const totals = new Map<string, number>()
  if (!report) return totals
  const rows = report.groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows)
    .filter((row) => row.parent === undefined)
  for (const row of rows) totals.set(row.key, (totals.get(row.key) ?? 0) + Number(row.total))
  return totals
}

/**
 * The biggest changes by absolute size, at most `CHANGES_LIMIT`; `null` when the previous period has no spending
 * (the block is hidden then).
 */
export function reviewChanges(
  current: CategoriesReport | null | undefined,
  previous: CategoriesReport | null | undefined,
): CategoryChange[] | null {
  const was = categoryTotals(previous)
  if (![...was.values()].some((total) => total !== 0)) return null
  const now = categoryTotals(current)
  const keys = new Set([...was.keys(), ...now.keys()])
  return [...keys]
    .map((key): CategoryChange => {
      const before = was.get(key) ?? 0
      const after = now.get(key) ?? 0
      const delta = after - before
      return { key, was: before, now: after, delta, deltaPct: before === 0 ? null : Math.round((delta / before) * 100) }
    })
    .filter((change) => change.delta !== 0)
    .sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta))
    .slice(0, CHANGES_LIMIT)
}
