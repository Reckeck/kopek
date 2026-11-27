import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { localDay } from '@/shared/lib/datetime'

import { monthAhead, plannedFrom } from '../lib/month-ahead'

/** The running month's calendar and what its regular payments still move from today on (boards 481915, 478478). */
export function useMonthAhead() {
  const today = localDay()
  const month = today.slice(0, 7)
  const calendar = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => call<CalendarMonth>('get_calendar', { month }),
    placeholderData: keepPreviousData,
  })
  const upcoming = computed(() => calendar.data.value?.upcoming ?? [])
  const ahead = computed(() => monthAhead(upcoming.value, today))
  const planned = computed(() => plannedFrom(upcoming.value, today))
  const currency = computed(() => calendar.data.value?.currency)
  /** The month's last day, `YYYY-MM-DD`. */
  const monthEnd = computed(() => {
    const [year, monthNumber] = month.split('-').map(Number)
    return `${month}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, '0')}`
  })
  return { today, month, monthEnd, calendar, upcoming, ahead, planned, currency }
}
