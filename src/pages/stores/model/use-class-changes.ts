import { type Ref, computed } from 'vue'
import { keepPreviousData, useQueries } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { presetRange } from '@/shared/lib/period'

import { type CapitalChange, type CapitalClass, type CapitalClassKey, changeSince } from '../lib/capital-classes'

/**
 * The change of each class of «Из чего состоит» over the chart's window: the capital report scoped to the class's
 * accounts (one query per class over all time, so a range switch never refetches), its last point against the
 * window's first month.
 */
export function useClassChanges(classes: Ref<CapitalClass[]>, fromMonth: Ref<string | undefined>) {
  const range = presetRange('all')
  const filters = computed(() =>
    classes.value.map((entry) => ({
      key: entry.key,
      filter: {
        scope: { store_ids: entry.nodes.map((node) => node.store.id), include_children: true },
        from: range.from,
        to: range.to,
        year: Number(range.to.slice(0, 4)),
        currency: null,
        real_terms: false,
      } satisfies ReportFilter,
    })),
  )
  const reports = useQueries({
    queries: computed(() =>
      filters.value.map(({ filter }) => ({
        queryKey: ['report', 'networth', filter],
        queryFn: () => call<AnalyticsReport>('get_report', { kind: 'networth', filter }),
        placeholderData: keepPreviousData,
      })),
    ),
  })
  return computed(() => {
    const changes = new Map<CapitalClassKey, CapitalChange>()
    filters.value.forEach(({ key }, index) => {
      const data = reports.value[index]?.data
      const points = data && 'networth' in data ? data.networth.points : []
      const change = changeSince(points, fromMonth.value)
      if (change) changes.set(key, change)
    })
    return changes
  })
}
