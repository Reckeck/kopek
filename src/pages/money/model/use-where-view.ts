import { computed } from 'vue'

import { useBudgetRows } from '@/widgets/budget-list'
import { useReport } from '@/entities/report'
import { currentMonth } from '@/shared/lib/period'

import { monthLimits } from '../lib/month-view'
import { whereView } from '../lib/where-view'

/**
 * «Куда делись» of the running month (board 450765): the where-it-went report over every wallet and the month's limits,
 * which the spending is measured against («потрачено из 86 000 ₽»).
 */
export function useWhereView() {
  const month = currentMonth()
  const report = useReport('where', () => ({
    scope: { store_ids: [], include_children: true },
    from: month,
    to: month,
    year: null,
    currency: null,
    real_terms: false,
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
  return { month, report, view, currency, limits }
}

export type WhereScreen = ReturnType<typeof useWhereView>
