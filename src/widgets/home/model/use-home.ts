import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useConversions } from '@/entities/currency'
import { useMonthFlow, useReport } from '@/entities/report'
import { isRentedHome, liveRoots, purposeGroup } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { useSettingsStore } from '@/shared/store/settings'

import { addDays, buildForecast } from '../lib/forecast'
import { useI18n } from 'vue-i18n'
import { expectedLine, useExpectedList } from '@/entities/expected'
import { formatDayMonthShort } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { expectedThisWeek, expectedTodos } from '../lib/expected-home'
import { agendaPayment, overdueBill } from '../lib/next-payment'

/** How many days «Ближайшие 7 дней» and the money forecast look ahead. */
export const UPCOMING_DAYS = 7
export const FORECAST_DAYS = 30
/** Operations in «Недавние операции». */
export const RECENT_COUNT = 4

/** Every query of the Home screen (boards 459404, 460443) and the figures derived from them. */
export function useHome() {
  const { t } = useI18n()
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
  const monthFlow = useMonthFlow(month)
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
  /** «N операций без категории · разобрать за минуту» (board 459404, «Нужно сделать»): only the count. */
  const uncategorized = useQuery({
    queryKey: ['transactions', 'home-uncategorized'],
    queryFn: () =>
      call<TxPage>('list_transactions_page', { filter: { ...emptyTxFilter(), category: '' }, offset: 0, limit: 1 }),
  })
  /** The month by category: `delta_pct` against the month before is the pill of «Куда ушли деньги». */
  const categories = useReport('categories', {
    scope: { store_ids: [], include_children: true },
    from: month,
    to: month,
    year: Number(month.slice(0, 4)),
    currency: null,
    real_terms: false,
  })
  const categoryDelta = computed(() => {
    const report = categories.data.value
    if (!report || !('categories' in report)) return new Map<string, number>()
    const rows = [...report.categories.top, ...report.categories.groups.flatMap((group) => group.rows)]
    return new Map(rows.filter((row) => row.delta_pct !== null).map((row) => [row.key, Number(row.delta_pct)]))
  })
  const tree = useStoreTree()
  const settings = useSettingsStore()
  const fx = useConversions()

  const accounts = computed(() => liveRoots(tree.data.value ?? []).filter((node) => !isRentedHome(node.store)))
  const capital = computed(() => summary.data.value?.net_worth ?? null)

  const expected = useExpectedList()
  const names = computed(
    () => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])),
  )
  /** «Пришли деньги?» and the overdue items of «Нужно сделать» (BQ7). */
  const expectedTodo = computed(() => expectedTodos(expected.data.value ?? [], today))
  /** The items whose window opens this week: rows of «Ближайшие 7 дней», read from the target's side. */
  const expectedWeek = computed(() =>
    expectedThisWeek(expected.data.value ?? [], today, addDays(today, UPCOMING_DAYS)).map((view) =>
      expectedLine(view, 'in', names.value, t, formatDayMonthShort),
    ),
  )
  /** A distribution part (BQ8) is named by its target account, the rest as a row from the target's side. */
  const expectedTitle = (view: ExpectedView) =>
    view.source && 'distribution' in view.source
      ? (names.value.get(view.to_store_id) ?? '')
      : expectedLine(view, 'in', names.value, t, formatDayMonthShort).title
  const week = computed(() => {
    const last = addDays(today, UPCOMING_DAYS)
    return (upcoming.data.value ?? []).filter((item) => item.date >= today && item.date <= last)
  })
  const nextPayment = computed(() => {
    const overdue = summary.data.value?.todos.find((todo) => todo.kind === 'utility_overdue') ?? null
    if (overdue) return overdueBill(overdue, summary.data.value?.budget_currency ?? null, t)
    const item = week.value.find((entry) => entry.amount !== null && Number(entry.amount) < 0)
    return item ? agendaPayment(item) : null
  })

  /**
   * The everyday money stepped by the plan: the line of «Деньги на 30 дней». The accounts are summed
   * in the base currency, so every planned amount is taken there too; one without a rate yet waits.
   */
  const forecast = computed(() => {
    if (!tree.data.value || !upcoming.data.value) return null
    const start = purposeGroup(tree.data.value, 'everyday').total
    const base = settings.baseCurrency
    const items = upcoming.data.value.map((item) => {
      if (item.amount === null || !item.asset) return item
      const inBase = fx.convertTo(Number(item.amount), item.asset.symbol, base)
      return { ...item, amount: inBase === null ? null : String(inBase) }
    })
    // Everyday spending between the planned days: the day's budget, in the base currency too.
    const budget = daily.data.value
    const perDay = budget ? (fx.convertTo(Number(budget.per_day), budget.currency, base) ?? 0) : 0
    return buildForecast(start, items, today, FORECAST_DAYS, Math.max(perDay, 0))
  })
  /** «Предупредить, если ниже»: the line the forecast should stay over; `null` when none is set. */
  const floor = computed(() => {
    const value = Number(settings.vault?.forecast_floor ?? Number.NaN)
    return Number.isFinite(value) && value > 0 ? value : null
  })

  return {
    today,
    month,
    daily,
    summary,
    upcoming,
    budgets,
    monthFlow,
    calendar,
    recent,
    uncategorized,
    categoryDelta,
    tree,
    accounts,
    capital,
    week,
    expectedTodo,
    expectedWeek,
    expectedTitle,
    nextPayment,
    forecast,
    floor,
  }
}

export type HomeData = ReturnType<typeof useHome>
