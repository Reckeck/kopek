import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import type { LimitCandidate } from '@/features/budget-edit'
import { call } from '@/shared/api/ipc'

import { freeAfterLimits } from '../lib/limits-view'
import { monthLimits } from '@/widgets/budget-sheets'
import type { CategoryView } from './use-category-view'

/**
 * What the overspend sheet (board 475736) needs beside the category: the other limits to move from, the days to the
 * month's end, the month's rest (the calendar's, as on the month screen) and what the limits leave of the income.
 */
export function useOverspend(view: CategoryView, enabled: Ref<boolean>) {
  const calendar = useQuery({
    queryKey: ['calendar', view.month],
    queryFn: () => call<CalendarMonth>('get_calendar', { month: view.month }),
    enabled,
  })
  const candidates = computed<LimitCandidate[]>(() =>
    view.budgets.rows.value.flatMap((row) => (row.status ? [{ status: row.status, name: row.name }] : [])),
  )
  const target = computed<LimitCandidate | null>(() => {
    const row = view.row.value
    return row?.status ? { status: row.status, name: view.name.value } : null
  })
  const daysLeft = computed(() => Math.max(0, view.days - Number(view.today.slice(8))))
  const left = computed(() => {
    const day = calendar.data.value?.days.find((item) => item.date === view.today)
    return day?.left === null || day?.left === undefined ? null : Number(day.left)
  })
  const free = computed(() => {
    const limits = monthLimits(candidates.value.map((candidate) => candidate.status))
    return freeAfterLimits(calendar.data.value?.pool, calendar.data.value?.currency, limits)?.free ?? null
  })
  const poolCurrency = computed(() => calendar.data.value?.currency)
  return { candidates, target, daysLeft, left, free, poolCurrency }
}
