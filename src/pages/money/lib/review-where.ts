import { type CategoryFilter, childTotals } from './review-categories'
import { categoryTotals } from './review-changes'

/**
 * «Куда уходит» of «Итоги» (budget v2, R4): the period's spending shared out by category — the biggest five, then
 * «Прочее» for the rest — as whole percentages that add up to 100.
 */

/** How many categories get their own part; the rest is «Прочее». */
export const WHERE_LIMIT = 5

/** A subcategory under its part: its sum and its share of the whole spending, in whole percent. */
export interface WhereChild {
  key: string
  total: number
  pct: number
}

/**
 * A part of the bar: a category, or «Прочее» (`key: null`), its sum (a parent's holds its subcategories) and its share
 * in whole percent, then its subcategories that spent, biggest first.
 */
export interface WhereShare {
  key: string | null
  total: number
  pct: number
  children: WhereChild[]
}

/** Whole percentages of `values` that add up to 100: the largest remainders get the leftover points. */
function wholePercents(values: readonly number[]): number[] {
  const sum = values.reduce((total, value) => total + value, 0)
  const exact = values.map((value) => (value / sum) * 100)
  const floors = exact.map(Math.floor)
  let left = 100 - floors.reduce((total, value) => total + value, 0)
  const order = exact
    .map((value, index) => ({ index, rest: value - floors[index] }))
    .sort((one, two) => two.rest - one.rest)
  for (const { index } of order) {
    if (left <= 0) break
    floors[index] += 1
    left -= 1
  }
  return floors
}

/** The parts of «Куда уходит», biggest first and «Прочее» last; `null` when the period spent nothing (the block hides). */
export function whereShares(
  report: CategoriesReport | null | undefined,
  filter: CategoryFilter = 'all',
): WhereShare[] | null {
  const spent = [...categoryTotals(report, filter)]
    .filter(([, total]) => total > 0)
    .sort(([, one], [, two]) => two - one)
  if (!spent.length) return null
  const whole = spent.reduce((sum, [, total]) => sum + total, 0)
  const subcategories = childTotals(report, filter)
  const childrenOf = (key: string): WhereChild[] =>
    [...(subcategories.get(key) ?? [])]
      .filter(([, total]) => total > 0)
      .sort(([, one], [, two]) => two - one)
      .map(([child, total]) => ({ key: child, total, pct: Math.round((total / whole) * 100) }))
  const parts: { key: string | null; total: number; children: WhereChild[] }[] = spent
    .slice(0, WHERE_LIMIT)
    .map(([key, total]) => ({ key, total, children: childrenOf(key) }))
  const rest = spent.slice(WHERE_LIMIT).reduce((sum, [, total]) => sum + total, 0)
  if (rest > 0) parts.push({ key: null, total: rest, children: [] })
  const percents = wholePercents(parts.map((part) => part.total))
  return parts.map((part, index) => ({ ...part, pct: percents[index] }))
}
