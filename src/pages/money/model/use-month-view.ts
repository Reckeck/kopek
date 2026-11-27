import { computed, shallowRef, watchEffect } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useBudgetRows } from '@/widgets/budget-list'
import { call } from '@/shared/api/ipc'
import { useMonthPace } from '@/shared/api/queries'
import { lastDay } from '@/shared/lib/drill'
import { localDate } from '@/shared/lib/planning'

import { isMonthCategory, monthElapsed, monthLimits, restOfMonth } from '../lib/month-view'
import { monthResult, paceFigures, pastMonthBudgets } from '../lib/past-month'
import type { BudgetMonth } from './use-budget-month'
import { usePastMonth } from './use-past-month'

/** How far ahead «Ещё в ноябре» asks the plan: enough to reach the end of any month. */
const AHEAD_DAYS = 31

/**
 * Every query of the Budget month (boards 439638, 439319) and the figures drawn from them. The running month reads the
 * backend's «now» (the limits' status, the pace, the day's budget); a closed month (`?month=`) reads history: today's
 * limits against what that month spent (`usePastMonth`). While a closed month loads, the screen keeps what it showed.
 */
export function useMonthView(shown: BudgetMonth) {
  const today = localDate(new Date())
  const running = today.slice(0, 7)
  const month = shown.month
  const isPast = computed(() => !shown.isCurrent.value)

  const daily = useQuery({ queryKey: ['daily-budget'], queryFn: () => call<DailyBudget>('get_daily_budget') })
  const calendar = useQuery({
    queryKey: ['calendar', running],
    queryFn: () => call<CalendarMonth>('get_calendar', { month: running }),
  })
  const upcoming = useQuery({
    queryKey: ['upcoming', AHEAD_DAYS],
    queryFn: () => call<UpcomingItem[]>('get_upcoming', { days: AHEAD_DAYS }),
  })
  const pace = useMonthPace()
  const budgets = useBudgetRows()
  const past = usePastMonth(
    month,
    computed(() => budgets.rows.value.map((row) => row.budget)),
    isPast,
  )

  /** What the screen draws for the month it shows: the categories with their status and the three figures. */
  const live = computed(() => {
    if (!isPast.value) {
      return {
        month: month.value,
        rows: budgets.rows.value.filter((row) => isMonthCategory(row.budget)),
        figures: paceFigures(pace.data.value),
      }
    }
    const kept = new Set(pastMonthBudgets(budgets.rows.value.map((row) => row.budget)).map((budget) => budget.id))
    const statuses = past.statuses.value
    return {
      month: month.value,
      rows: budgets.rows.value
        .filter((row) => kept.has(row.budget.id))
        .map((row) => ({ ...row, status: statuses.get(row.budget.id) ?? null })),
      figures: past.figures.value,
    }
  })
  /** A closed month is shown once all its reports landed; until then the last shown month stays (rule 17). */
  const settled = computed(() => !isPast.value || (budgets.ready.value && !past.pending.value))
  const held = shallowRef(settled.value ? live.value : null)
  watchEffect(() => {
    if (settled.value) held.value = live.value
  })

  /** The category and wallet limits shown: on a closed month only the monthly ones (`pastMonthBudgets`). */
  const rows = computed(() => held.value?.rows ?? [])
  const figures = computed(() => held.value?.figures ?? null)
  /** The month the drawn figures belong to (the previous one while the next loads). */
  const drawnMonth = computed(() => held.value?.month ?? month.value)
  /** The drawn month is a closed one: the result instead of the pace, no «Ещё в ноябре». */
  const drawnPast = computed(() => drawnMonth.value !== running)
  const rowsLoading = computed(() => budgets.loading.value || held.value === null)
  const rowsError = computed(() => budgets.error.value ?? (isPast.value ? past.error.value : null))
  const refetch = () => Promise.all([budgets.refetch(), ...(isPast.value ? [past.refetch()] : [])])

  const monthEnd = computed(() =>
    drawnPast.value ? lastDay(drawnMonth.value) : (calendar.data.value?.days.at(-1)?.date ?? null),
  )
  /** «Осталось до 30 ноября»: the month's pool less what is spent, as on Home. */
  const left = computed(() => calendar.data.value?.days.find((day) => day.date === today)?.left ?? null)
  const onPace = computed(() => Number(daily.data.value?.left_today ?? 0) >= 0)
  const limits = computed(() => monthLimits(rows.value.flatMap((row) => (row.status ? [row.status] : []))))
  /** «Итог октября»: a closed month's limits against what it spent. */
  const result = computed(() => (drawnPast.value ? monthResult(limits.value) : null))
  /** The pace tick of every bar on the screen: today of the month's days; a closed month is gone whole. */
  const monthGone = computed(() =>
    drawnPast.value ? 100 : monthElapsed(today, pace.data.value?.day, pace.data.value?.days),
  )
  const ahead = computed(() => restOfMonth(upcoming.data.value ?? [], today))

  return {
    today,
    month,
    drawnMonth,
    isPast: drawnPast,
    shown,
    daily,
    calendar,
    upcoming,
    pace,
    budgets,
    rows,
    rowsLoading,
    rowsError,
    refetch,
    figures,
    monthEnd,
    left,
    onPace,
    limits,
    result,
    ahead,
    monthGone,
  }
}

export type MonthView = ReturnType<typeof useMonthView>
