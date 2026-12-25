import { type CategoryFilter, childTotals, spendingRows } from './review-categories'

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
  /** The category's subcategories that spent in either period, biggest change first; empty without any. */
  children: CategoryChange[]
}

/** What each spending category (a top-level row of the mandatory or flexible group) spent over the report, by key. */
export function categoryTotals(
  report: CategoriesReport | null | undefined,
  filter: CategoryFilter = 'all',
): Map<string, number> {
  const totals = new Map<string, number>()
  for (const row of spendingRows(report, filter)) {
    if (row.parent === undefined) totals.set(row.key, (totals.get(row.key) ?? 0) + Number(row.total))
  }
  return totals
}

/** One category's change from `before` to `after`. */
function changeOf(key: string, before: number, after: number, children: CategoryChange[] = []): CategoryChange {
  const delta = after - before
  return {
    key,
    was: before,
    now: after,
    delta,
    deltaPct: before === 0 ? null : Math.round((delta / before) * 100),
    children,
  }
}

const byChange = (left: CategoryChange, right: CategoryChange) => Math.abs(right.delta) - Math.abs(left.delta)

/** The changes of a parent's subcategories; the ones that spent nothing in both periods are left out. */
function childChanges(
  parent: string,
  was: Map<string, Map<string, number>>,
  now: Map<string, Map<string, number>>,
): CategoryChange[] {
  const before = was.get(parent) ?? new Map<string, number>()
  const after = now.get(parent) ?? new Map<string, number>()
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((key) => changeOf(key, before.get(key) ?? 0, after.get(key) ?? 0))
    .filter((change) => change.was !== 0 || change.now !== 0)
    .sort(byChange)
}

/**
 * The biggest changes by absolute size, at most `CHANGES_LIMIT`; `null` when the previous period has no spending
 * (the block is hidden then).
 */
export function reviewChanges(
  current: CategoriesReport | null | undefined,
  previous: CategoriesReport | null | undefined,
  filter: CategoryFilter = 'all',
): CategoryChange[] | null {
  const was = categoryTotals(previous, filter)
  if (![...was.values()].some((total) => total !== 0)) return null
  const now = categoryTotals(current, filter)
  const childrenWas = childTotals(previous, filter)
  const childrenNow = childTotals(current, filter)
  const keys = new Set([...was.keys(), ...now.keys()])
  return [...keys]
    .map((key) => changeOf(key, was.get(key) ?? 0, now.get(key) ?? 0, childChanges(key, childrenWas, childrenNow)))
    .filter((change) => change.delta !== 0)
    .sort(byChange)
    .slice(0, CHANGES_LIMIT)
}
