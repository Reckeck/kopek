import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'

import { paceMarkers, paceScenarios, priciestDay, toPaceDay } from '../lib/pace-view'

/**
 * «Темп месяца» (boards 475205, 996696): the running month's calendar (the pool left after each day, a forecast
 * ahead of today), today's allowance for the «в темпе» mark, and the figures drawn from them. The calendar query
 * is the month screen's, so coming from there it is already loaded.
 */
export function usePaceView() {
  const today = localDate(new Date())
  const month = today.slice(0, 7)

  const daily = useQuery({ queryKey: ['daily-budget'], queryFn: () => call<DailyBudget>('get_daily_budget') })
  const calendar = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => call<CalendarMonth>('get_calendar', { month }),
  })
  const categories = useCategories()

  const days = computed(() => (calendar.data.value?.days ?? []).map(toPaceDay))
  const monthEnd = computed(() => calendar.data.value?.days.at(-1)?.date ?? null)
  const todayDay = computed(() => days.value.find((day) => day.date === today) ?? null)
  /** «Осталось до 30 ноября» and «1 900 ₽ в день — и выйдете в ноль»: today's rest and its even share. */
  const left = computed(() => todayDay.value?.left ?? null)
  const perDay = computed(() => todayDay.value?.perDayLeft ?? null)
  const onPace = computed(() => Number(daily.data.value?.left_today ?? 0) >= 0)
  const budget = computed(() => {
    const pool = calendar.data.value?.budget
    return pool === null || pool === undefined ? null : Number(pool)
  })
  /** The chart has a line only with an allowance: every day then carries what is left. */
  const chartDays = computed(() =>
    days.value.every((day) => day.left !== null)
      ? days.value.map((day) => ({ date: day.date, left: day.left ?? 0, forecast: day.forecast }))
      : [],
  )
  const scenarios = computed(() => paceScenarios(days.value))
  const markers = computed(() => paceMarkers(days.value))
  const priciest = computed(() => priciestDay(days.value))
  const currency = computed(() => calendar.data.value?.currency ?? daily.data.value?.currency)

  return {
    today,
    month,
    daily,
    calendar,
    categories,
    days,
    monthEnd,
    left,
    perDay,
    onPace,
    budget,
    chartDays,
    scenarios,
    markers,
    priciest,
    currency,
  }
}

export type PaceView = ReturnType<typeof usePaceView>
