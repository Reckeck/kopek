import { categoryTotals } from './review-changes'

/**
 * «Сравнить месяцы» of «Итоги» (budget v2, R6): two single months side by side. The mandatory and everyday totals
 * come first, then the categories of either month; every row has the two sums and their difference (month B less month A).
 */

/** What a month's two reports give: the categories and the cash flow of the one month. */
export interface MonthReports {
  categories: CategoriesReport | null | undefined
  cashflow: CashflowReport | null | undefined
}

export interface CompareRow {
  /** A total (`fixed` mandatory, `daily` non-mandatory) or a category with its `key`. */
  kind: 'total' | 'category'
  key: string
  /** Month A and month B, and `second - first`. */
  first: number
  second: number
  diff: number
}

function compareRow(kind: CompareRow['kind'], key: string, first: number, second: number): CompareRow {
  return { kind, key, first, second, diff: second - first }
}

const spendOf = (reports: MonthReports, field: 'fixed' | 'daily') => Number(reports.cashflow?.total[field] ?? 0)

/** The rows of the comparison of month A with month B; the categories go biggest first. */
export function compareMonths(first: MonthReports, second: MonthReports): CompareRow[] {
  const totals = (['fixed', 'daily'] as const).map((field) =>
    compareRow('total', field, spendOf(first, field), spendOf(second, field)),
  )
  const sumsA = categoryTotals(first.categories)
  const sumsB = categoryTotals(second.categories)
  const categories = [...new Set([...sumsA.keys(), ...sumsB.keys()])]
    .map((key) => compareRow('category', key, sumsA.get(key) ?? 0, sumsB.get(key) ?? 0))
    .sort((left, right) => Math.max(right.first, right.second) - Math.max(left.first, left.second))
  return [...totals, ...categories]
}
