import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { currentMonth } from '@/shared/lib/period'

/** What each category took this month: the categories report of the running month, by key, in its currency. */
export function useCategoryMonth(enabled: MaybeRefOrGetter<boolean>) {
  const month = currentMonth()
  const filter = (): ReportFilter => ({
    scope: { store_ids: [], include_children: true },
    from: month,
    to: month,
    year: null,
    currency: null,
    real_terms: false,
  })
  // The key of `useReport` (entities/report), so the categories report of the month is fetched once for both.
  const report = useQuery({
    queryKey: ['report', 'categories', filter()],
    queryFn: () => call<AnalyticsReport>('get_report', { kind: 'categories', filter: filter() }),
    placeholderData: keepPreviousData,
    enabled: computed(() => toValue(enabled)),
  })
  const totals = computed(() => {
    const data = report.data.value
    const out = new Map<string, string>()
    if (!data || !('categories' in data)) return out
    for (const block of data.categories.groups) {
      for (const row of block.rows) if (row.key && Number(row.total) !== 0) out.set(row.key, row.total)
    }
    return out
  })
  const currency = computed(() => {
    const data = report.data.value
    return data && 'categories' in data ? data.categories.meta.currency : ''
  })
  return { month, totals, currency }
}
