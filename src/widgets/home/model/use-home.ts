import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { liveRoots, purposeGroup } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { addDays, buildForecast } from '../lib/forecast'

/** How many days «Ближайшие 7 дней» and the money forecast look ahead. */
export const UPCOMING_DAYS = 7
export const FORECAST_DAYS = 30
/** Operations in «Недавние операции». */
export const RECENT_COUNT = 4

/** Every query of the Home screen (boards 459404, 460443) and the figures derived from them. */
export function useHome() {
  const today = localDate(new Date())
  const month = today.slice(0, 7)

  const daily = useQuery({ queryKey: ['daily-budget'], queryFn: () => call<DailyBudget>('get_daily_budget') })
  const summary = useQuery({
    queryKey: ['upcoming', 'dashboard-today'],
    queryFn: () => call<DashboardToday>('get_dashboard_today'),
  })
  const upcoming = useQuery({
    queryKey: ['upcoming', FORECAST_DAYS],
    queryFn: () => call<UpcomingItem[]>('get_upcoming', { days: FORECAST_DAYS }),
  })
  const budgets = useQuery({ queryKey: ['budget-status'], queryFn: () => call<BudgetStatus[]>('get_budget_status') })
  const calendar = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => call<CalendarMonth>('get_calendar', { month }),
    placeholderData: keepPreviousData,
  })
  const recent = useQuery({
    queryKey: ['transactions', 'home-recent'],
    queryFn: () => call<TxPage>('list_transactions_page', { filter: emptyTxFilter(), offset: 0, limit: RECENT_COUNT }),
  })
  const tree = useStoreTree()

  const accounts = computed(() => liveRoots(tree.data.value ?? []))
  const capital = computed(() => summary.data.value?.net_worth ?? null)

  const week = computed(() => {
    const last = addDays(today, UPCOMING_DAYS)
    return (upcoming.data.value ?? []).filter((item) => item.date >= today && item.date <= last)
  })
  /** The next payment going out: the «Ближайший платёж» tile. */
  const nextPayment = computed(() => week.value.find((item) => item.amount !== null && Number(item.amount) < 0) ?? null)

  /** The everyday money stepped by the plan: the line of «Деньги на 30 дней». */
  const forecast = computed(() => {
    if (!tree.data.value || !upcoming.data.value) return null
    const start = purposeGroup(tree.data.value, 'everyday').total
    return buildForecast(start, upcoming.data.value, today, FORECAST_DAYS)
  })

  return {
    today,
    month,
    daily,
    summary,
    upcoming,
    budgets,
    calendar,
    recent,
    tree,
    accounts,
    capital,
    week,
    nextPayment,
    forecast,
  }
}

export type HomeData = ReturnType<typeof useHome>
