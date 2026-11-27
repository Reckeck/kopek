import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { useReport } from '@/entities/report'
import { currentMonth } from '@/shared/lib/period'

import { categoryHistories, historyFilter } from '../lib/category-history'

/**
 * What each category spent over the three months before this one and this month so far (the categories report), in
 * `currency` (the limits' one; the budget currency when null). Read by the limit editor's hint and chips and by the
 * limits' «Как в октябре» / «По среднему».
 */
export function useCategoryHistory(
  currency: MaybeRefOrGetter<string | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const month = currentMonth()
  const report = useReport('categories', () => historyFilter(month, toValue(currency)), { enabled })
  const histories = computed(() => {
    const data = report.data.value
    return categoryHistories(data && 'categories' in data ? data.categories : null)
  })
  return { month, report, histories }
}
