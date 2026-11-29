/**
 * A subcategory's limit against its parent's (board «Subcategory limit» 524088 / 1000241): the parent's limit covers
 * its subcategories, so a subcategory's own limit may not exceed it, and what the subcategories with limits take
 * leaves the rest to the others.
 */

/** A subcategory with its own limit. */
export interface ChildLimit {
  key: string
  limit: number
}

export interface ParentLimit {
  parent: string
  limit: number
  currency: string
  /** The subcategories with limits, this one (with the typed sum) included. */
  children: ChildLimit[]
  /** What the subcategories without a limit of their own share: the parent's limit less those. */
  rest: number
}

const categoryOf = (budget: Budget) =>
  typeof budget.target === 'object' && 'category' in budget.target ? budget.target.category : null

/**
 * The parent's limit for the subcategory `key` (of `parent`), in force for `period`, with its siblings' limits of the
 * same period and currency; `typed` is the sum being entered for `key`, `editing` the stored limit it replaces.
 * `null` when the category has no parent or the parent has no such limit.
 */
export function parentLimit(
  budgets: readonly Budget[],
  categories: readonly Pick<Category, 'key' | 'parent'>[],
  key: string,
  period: BudgetPeriod,
  typed: number,
  editing: string | null = null,
): ParentLimit | null {
  const parent = categories.find((entry) => entry.key === key)?.parent
  if (!parent) return null
  const live = budgets.filter((budget) => budget.active && budget.period === period)
  const own = live.find((budget) => categoryOf(budget) === parent)
  if (!own) return null
  const siblings = new Set(
    categories.filter((entry) => entry.parent === parent && entry.key !== key).map((entry) => entry.key),
  )
  const children: ChildLimit[] = live
    .filter(
      (budget) => budget.id !== editing && budget.currency === own.currency && siblings.has(categoryOf(budget) ?? ''),
    )
    .map((budget) => ({ key: categoryOf(budget) ?? '', limit: Number(budget.limit) }))
  if (typed > 0) children.unshift({ key, limit: typed })
  const limit = Number(own.limit)
  const rest = Math.max(0, limit - children.reduce((sum, child) => sum + child.limit, 0))
  return { parent, limit, currency: own.currency, children, rest }
}
