import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { spanOf } from '@/shared/lib/chart-span'
import { currentMonth, dayKey } from '@/shared/lib/period'
import { useQueryPatch } from '@/shared/lib/query-patch'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import type { CalendarSpan } from '@/shared/ui/month-calendar'

import { type CalendarMetric, metricOf, spendingCells } from '../spending-calendar.lib'

const first = (raw: unknown) => (Array.isArray(raw) ? raw[0] : raw)
const MONTH = /^\d{4}-\d{2}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * The spending calendar's state, kept in the address so Back and a reload keep it (rule 12 of the UI skill): the month
 * (`?month=`, the running one by default), the chosen day (`?day=`, none: the panel is closed), the metric
 * (`?metric=`) and the dragged span (`?span=from..to`). The month's calendar and the chosen day's operations are queried
 * here. The day's list is every operation of that day, as the cells count them: `get_calendar` takes no list filter, so
 * a filter kept from the list would empty a day that the cell shows spent (Q101).
 */
export function useSpendingCalendar() {
  const route = useRoute()
  const today = dayKey()
  const set = useQueryPatch()

  const day = computed<string | null>({
    get: () => {
      const value = first(route.query.day)
      return typeof value === 'string' && DAY.test(value) ? value : null
    },
    set: (value) => set({ day: value ?? undefined }),
  })
  const month = computed<string>({
    get: () => {
      const value = first(route.query.month)
      if (typeof value === 'string' && MONTH.test(value)) return value
      return day.value?.slice(0, 7) ?? currentMonth()
    },
    set: (value) => set({ month: value === currentMonth() ? undefined : value }),
  })
  const metric = computed<CalendarMetric>({
    get: () => metricOf(route.query.metric),
    set: (value) => set({ metric: value === 'spent' ? undefined : value }),
  })
  const span = computed<CalendarSpan | null>({
    get: () => {
      const [from, to] = String(first(route.query.span) ?? '').split('..')
      return spanOf(from, to)
    },
    set: (value) => set({ span: value ? `${value.from}..${value.to}` : undefined }),
  })

  const calendar = useQuery({
    queryKey: computed(() => ['calendar', month.value]),
    placeholderData: keepPreviousData,
    queryFn: () => call<CalendarMonth>('get_calendar', { month: month.value }),
  })
  const dayQuery = useQuery({
    // no placeholder: another day's operations under this day's title
    queryKey: computed(() => ['transactions', 'day', day.value]),
    enabled: computed(() => day.value !== null),
    queryFn: () =>
      call<Transaction[]>('list_transactions', {
        filter: emptyTxFilter({ from: day.value, to: day.value }),
      }),
  })
  const cells = computed(() => (calendar.data.value ? spendingCells(calendar.data.value, metric.value, today) : {}))
  /** The chosen day of the shown month's data; a day of another month waits for that month. */
  const shownDay = computed(() => calendar.data.value?.days.find((entry) => entry.date === day.value) ?? null)
  /** «Впереди»: what the running month still has planned. */
  const ahead = computed(() => (calendar.data.value?.upcoming ?? []).filter((item) => item.date > today).slice(0, 5))

  return { today, day, month, metric, span, calendar, dayQuery, cells, shownDay, ahead }
}
