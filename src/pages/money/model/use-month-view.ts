import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useBudgetRows } from '@/widgets/budget-list'
import { call } from '@/shared/api/ipc'
import { useMonthPace } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'

import { isMonthCategory, monthElapsed, monthLimits, restOfMonth } from '../lib/month-view'

/** How far ahead «Ещё в ноябре» asks the plan: enough to reach the end of any month. */
const AHEAD_DAYS = 31

/**
 * Every query of the Budget month (boards 439638, 439319) and the figures drawn from them. It is the running
 * month: the limits' status and the pace are the backend's «now».
 */
export function useMonthView() {
  const today = localDate(new Date())
  const month = today.slice(0, 7)

  const daily = useQuery({ queryKey: ['daily-budget'], queryFn: () => call<DailyBudget>('get_daily_budget') })
  const calendar = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => call<CalendarMonth>('get_calendar', { month }),
  })
  const upcoming = useQuery({
    queryKey: ['upcoming', AHEAD_DAYS],
    queryFn: () => call<UpcomingItem[]>('get_upcoming', { days: AHEAD_DAYS }),
  })
  const pace = useMonthPace()
  const budgets = useBudgetRows()

  const monthEnd = computed(() => calendar.data.value?.days.at(-1)?.date ?? null)
  /** «Осталось до 30 ноября»: the month's pool less what is spent, as on Home. */
  const left = computed(() => calendar.data.value?.days.find((day) => day.date === today)?.left ?? null)
  const onPace = computed(() => Number(daily.data.value?.left_today ?? 0) >= 0)
  const limits = computed(() => monthLimits(budgets.rows.value.flatMap((row) => (row.status ? [row.status] : []))))
  /** The category and wallet limits in force (`isMonthCategory`). */
  const rows = computed(() => budgets.rows.value.filter((row) => isMonthCategory(row.budget)))
  /** The pace tick of every bar on the screen: today of the month's days. */
  const monthGone = computed(() => monthElapsed(today, pace.data.value?.day, pace.data.value?.days))
  const ahead = computed(() => restOfMonth(upcoming.data.value ?? [], today))

  return {
    today,
    month,
    daily,
    calendar,
    upcoming,
    pace,
    budgets,
    rows,
    monthEnd,
    left,
    onPace,
    limits,
    ahead,
    monthGone,
  }
}

export type MonthView = ReturnType<typeof useMonthView>
