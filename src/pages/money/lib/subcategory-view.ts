/**
 * Subcategory rows of a month (spec «Subcategories», boards 523846, 524274, 524515): a parent's children from the
 * categories report with their share of the parent, the «Без подкатегории» rest (`direct`), a child's own limit, and
 * whether the children add up to more than the parent (`children_overlap`).
 */

/** A subcategory's own monthly limit with what it spent, in the limit's currency. */
export interface OwnLimit {
  limit: number
  spent: number
  currency: string
  /** Share of the limit used, 0…1+. */
  used: number
}

/** A row under a parent: a subcategory or the «Без подкатегории» rest. */
export interface SubcategoryLine {
  /** The subcategory's key; `''` for «Без подкатегории». */
  key: string
  amount: number
  /** Share of the parent's month, percent, rounded. */
  share: number
  own: OwnLimit | null
}

export interface SubcategoryTree {
  parent: string
  total: number
  /** Subcategories biggest first, then «Без подкатегории» when the parent has operations of its own. */
  lines: SubcategoryLine[]
  /** The subcategory rows add up to more than the parent. */
  overlap: boolean
}

/** The rows of every block of the report, flat. */
export function reportRows(report: CategoriesReport | null | undefined): CategoryRow[] {
  return report?.groups.flatMap((block) => block.rows) ?? []
}

/** The month index of `month` in the report, the last one by default. */
function monthIndex(report: CategoriesReport, month?: string): number {
  const index = month ? report.meta.months.indexOf(month) : -1
  return index >= 0 ? index : report.meta.months.length - 1
}

/**
 * The tree of `parent` over the report's `month` (or the report's whole period when it is one month). `own` gives
 * a subcategory's own limit. `null` when the parent has no subcategory rows that month.
 */
export function subcategoryTree(
  report: CategoriesReport | null | undefined,
  parent: string,
  own: (key: string) => OwnLimit | null = () => null,
  month?: string,
): SubcategoryTree | null {
  if (!report) return null
  const rows = reportRows(report)
  const head = rows.find((row) => row.key === parent && !row.parent)
  const children = rows.filter((row) => row.parent === parent)
  if (!head || !children.length) return null
  const index = monthIndex(report, month)
  const single = report.meta.months.length === 1
  const cell = (row: CategoryRow) => Number(row.cells[index] ?? 0)
  const total = cell(head)
  const share = (amount: number) => (total > 0 && amount > 0 ? Math.round((amount / total) * 100) : 0)
  const lines: SubcategoryLine[] = children
    .map((row) => ({ key: row.key, amount: cell(row), share: share(cell(row)), own: own(row.key) }))
    .filter((line) => line.amount !== 0 || line.own)
    .sort((left, right) => right.amount - left.amount)
  // `direct` covers the report's period: exact only for a one-month report.
  const direct = single
    ? Number(head.direct ?? 0)
    : Math.max(0, total - lines.reduce((sum, line) => sum + line.amount, 0))
  if (direct !== 0) lines.push({ key: '', amount: direct, share: share(direct), own: null })
  return { parent, total, lines, overlap: Boolean(head.children_overlap) }
}

/** A top-level row of «Куда ушли деньги»: its month and, with subcategories, its tree. */
export interface WhereCategory {
  key: string
  amount: number
  tree: SubcategoryTree | null
}

/** The spending top-level rows of the month (fixed and everyday), biggest first, each with its subcategories. */
export function whereCategories(report: CategoriesReport | null | undefined): WhereCategory[] {
  if (!report) return []
  return report.groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows.filter((row) => !row.parent && row.key))
    .map((row) => ({ key: row.key, amount: Number(row.total), tree: subcategoryTree(report, row.key) }))
    .filter((row) => row.amount > 0)
    .sort((left, right) => right.amount - left.amount)
}

/** The month's spending blocks add up to more than their totals: some operations sit in several categories. */
export function spendingOverlap(report: CategoriesReport | null | undefined): boolean {
  return Boolean(report?.groups.some((block) => (block.group === 'fixed' || block.group === 'daily') && block.overlap))
}

/** A subcategory's own monthly category limit from the limits with their status; `null` without one. */
export function ownLimitOf(
  rows: readonly { budget: Budget; status: BudgetStatus | null }[],
  key: string,
): OwnLimit | null {
  const row = rows.find(
    ({ budget }) =>
      budget.active &&
      typeof budget.target === 'object' &&
      'category' in budget.target &&
      budget.target.category === key,
  )
  if (!row) return null
  const limit = Number(row.budget.limit)
  const spent = Number(row.status?.spent ?? 0)
  return { limit, spent, currency: row.budget.currency, used: limit > 0 ? spent / limit : 0 }
}
