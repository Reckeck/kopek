import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { currentMonth } from '@/shared/lib/period'

import { monthFromQuery, monthQuery, stepMonth } from '../lib/budget-month'

/**
 * The month the Budget screens show, kept in the address (`?month=YYYY-MM`; none = the running month) so it survives
 * «Back», a reload and the «Месяц / План» switch. Moving to another month replaces the address: the arrows do not
 * pile up history.
 */
export function useBudgetMonth() {
  const route = useRoute()
  const router = useRouter()
  const now = currentMonth()
  const month = computed(() => monthFromQuery(route.query.month, now))
  const isCurrent = computed(() => month.value === now)
  /** The query of the shown month, for links between the Budget screens. */
  const query = computed(() => monthQuery(month.value, now))
  const prev = computed(() => stepMonth(month.value, -1, now))
  const next = computed(() => stepMonth(month.value, 1, now))

  function go(target: string | null) {
    if (!target || target === month.value) return
    const { month: _shown, ...rest } = route.query
    void router.replace({ query: { ...rest, ...monthQuery(target, now) } })
  }

  return { now, month, isCurrent, query, prev, next, go }
}

export type BudgetMonth = ReturnType<typeof useBudgetMonth>
