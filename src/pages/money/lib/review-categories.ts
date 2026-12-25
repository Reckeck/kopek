/**
 * The categories of «Итоги» (budget v2, R4 and R5) in one place: the filter «Все / Обязательные / Необязательные» over
 * the report's spending blocks, and a parent's subcategories with what each spent over the report.
 */

/** The filter over the spending categories: all of them, the mandatory (`fixed`) or the flexible (`daily`) group. */
export const CATEGORY_FILTERS = ['all', 'fixed', 'daily'] as const
export type CategoryFilter = (typeof CATEGORY_FILTERS)[number]

/** The spending groups of the report «Итоги» lists; savings are put aside, not spent, and are not among them. */
const SPENDING_GROUPS: readonly (CategoryGroup | null)[] = ['fixed', 'daily']

/** Narrows an address or control value to a filter; anything else reads as `all`. */
export function parseCategoryFilter(value: unknown): CategoryFilter {
  return CATEGORY_FILTERS.find((filter) => filter === value) ?? 'all'
}

/** Every row (top-level and subcategory) of the spending blocks that `filter` lets through. */
export function spendingRows(
  report: CategoriesReport | null | undefined,
  filter: CategoryFilter = 'all',
): CategoryRow[] {
  if (!report) return []
  return report.groups
    .filter((block) => SPENDING_GROUPS.includes(block.group) && (filter === 'all' || block.group === filter))
    .flatMap((block) => block.rows)
}

/** What each subcategory spent over the report, grouped by the parent's key (a parent's own sum already holds them). */
export function childTotals(
  report: CategoriesReport | null | undefined,
  filter: CategoryFilter = 'all',
): Map<string, Map<string, number>> {
  const byParent = new Map<string, Map<string, number>>()
  for (const row of spendingRows(report, filter)) {
    if (row.parent === undefined) continue
    const children = byParent.get(row.parent) ?? new Map<string, number>()
    children.set(row.key, (children.get(row.key) ?? 0) + Number(row.total))
    byParent.set(row.parent, children)
  }
  return byParent
}
