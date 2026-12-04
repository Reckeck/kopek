import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { useBudgetRows } from '@/widgets/budget-sheets'
import { useReport } from '@/entities/report'
import { currentMonth } from '@/shared/lib/period'
import { useReportBasisStore } from '@/shared/store'

import { monthLimits } from '@/widgets/budget-sheets'
import { spendingOverlap, whereCategories } from '../lib/subcategory-view'
import { whereView } from '../lib/where-view'
import { useMonthSubcategories } from './use-month-subcategories'

/**
 * «Куда делись» of a month (board 450765; the running one unless `shown` names another, as the one Budget page does):
 * the where-it-went report over every wallet and the month's limits, which the spending is measured against
 * («потрачено из 86 000 ₽»).
 */
export function useWhereView(shown: MaybeRefOrGetter<string> = currentMonth()) {
  const month = computed(() => toValue(shown))
  const reading = useReportBasisStore()
  const report = useReport('where', () => ({
    scope: { store_ids: [], include_children: true },
    from: month.value,
    to: month.value,
    year: null,
    currency: null,
    real_terms: false,
    basis: reading.basis,
  }))
  const data = computed(() => {
    const value = report.data.value
    return value && 'where' in value ? value.where : null
  })
  const view = computed(() => whereView(data.value))
  const currency = computed(() => data.value?.meta.currency)
  const budgets = useBudgetRows()
  /** «из 86 000 ₽» only when the limits are in the report's currency. */
  const limits = computed(() => {
    const sum = monthLimits(budgets.rows.value.flatMap((row) => (row.status ? [row.status] : [])))
    return sum && sum.currency.toLowerCase() === currency.value?.toLowerCase() ? sum : null
  })
  /** «Куда ушли деньги» (boards 524274, 524802): the month's categories with their subcategories, in the base currency. */
  const tree = useMonthSubcategories(month, null)
  const categories = computed(() => whereCategories(tree.data.value))
  const overlap = computed(() => spendingOverlap(tree.data.value))
  /** By how much a category went over its limit this month (the «+1 800 ₽» pill), in the report's currency only. */
  const overOf = (key: string) => {
    const row = budgets.rows.value.find(
      ({ budget, status }) =>
        status &&
        budget.active &&
        budget.period === 'month' &&
        typeof budget.target === 'object' &&
        'category' in budget.target &&
        budget.target.category === key &&
        budget.currency.toLowerCase() === tree.data.value?.meta.currency.toLowerCase(),
    )
    const remaining = Number(row?.status?.remaining ?? 0)
    return remaining < 0 ? -remaining : 0
  }
  return { month, report, view, currency, limits, tree, categories, overlap, overOf }
}

export type WhereScreen = ReturnType<typeof useWhereView>
