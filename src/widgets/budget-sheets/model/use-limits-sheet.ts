import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useBudgetRows } from './use-budget-rows'
import { type CategoryHistory, limitFromHistory, useCategoryHistory } from '@/features/budget-edit'
import { useBudgetOverview } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { localDate } from '@/shared/lib/planning'
import { useSettingsStore } from '@/shared/store/settings'

import { monthLimits } from '../lib/month-view'
import { monthGone, planFormula, usualLimit } from '../lib/sheets-view'

/** How many categories without a limit the sheet offers one for. */
const OFFERED = 8

export interface NoLimitRow {
  key: string
  name: string
  usual: number
}

const categoryOf = (budget: Budget) =>
  typeof budget.target === 'object' && 'category' in budget.target ? budget.target.category : null

/** What a category usually spends: the mean of the three months before, else what it has spent this month. */
const usualOf = (history: CategoryHistory | undefined) =>
  history && history.average > 0 ? history.average : (history?.thisMonth ?? 0)

/**
 * What the limits sheet draws for `month` (the running one): the limits with their status, the total for flexible
 * spending against them, the categories that spend without a limit, and the sums history offers.
 */
export function useLimitsSheet(
  month: MaybeRefOrGetter<string>,
  open: MaybeRefOrGetter<boolean>,
  focus: MaybeRefOrGetter<string>,
) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const budgets = useBudgetRows()
  const categories = useCategories()
  const calendar = useQuery({
    queryKey: computed(() => ['calendar', toValue(month)]),
    queryFn: () => call<CalendarMonth>('get_calendar', { month: toValue(month) }),
    enabled: () => toValue(open),
    placeholderData: keepPreviousData,
  })
  const limits = computed(() => monthLimits(budgets.rows.value.flatMap((row) => (row.status ? [row.status] : []))))
  const currency = computed(() => limits.value?.currency ?? (settings.vault?.budget_currency || settings.baseCurrency))
  const { histories } = useCategoryHistory(currency, open)
  const overview = useBudgetOverview(month, { enabled: open })
  const flexible = computed(() =>
    overview.data.value ? new Set(overview.data.value.categories.map((row) => row.category_id)) : null,
  )

  const formula = computed(() => {
    const own = planFormula(calendar.data.value?.pool)
    return own && calendar.data.value?.currency.toLowerCase() === currency.value.toLowerCase() ? own : null
  })
  /** The month's total limit («All spending»): the head of the sheet, not a row. */
  const totalRow = computed(
    () => budgets.rows.value.find((row) => row.budget.target === 'total' && row.budget.period === 'month') ?? null,
  )
  const rows = computed(() =>
    budgets.rows.value.filter((row) => row !== totalRow.value && row.budget.target !== 'total'),
  )
  /** What is left of the total once the category limits are set; none without a total or with another currency. */
  const free = computed(() => {
    const total = totalRow.value
    const set = limits.value
    if (!total || !set || total.budget.currency.toLowerCase() !== set.currency.toLowerCase()) return null
    return Number(total.budget.limit) - set.limit
  })
  /** The sum offered for a new total limit: the flexible amount of the plan, else what the limits add up to. */
  const suggestedTotal = computed(() => {
    const flexible = formula.value?.flexible ?? 0
    return Math.round(flexible > 0 ? flexible : (limits.value?.limit ?? 0))
  })

  const pace = computed(() => monthGone(toValue(month), localDate(new Date())))

  const limited = computed(
    () =>
      new Set(
        budgets.rows.value.flatMap((row) => {
          const key = categoryOf(row.budget)
          return key && row.budget.period === 'month' ? [key] : []
        }),
      ),
  )
  const parentOf = (key: string) => categories.data.value?.find((entry) => entry.key === key)?.parent ?? null
  const withoutLimit = computed<NoLimitRow[]>(() => {
    const wanted = toValue(focus)
    const rows = [...histories.value]
      .filter(([key]) => !limited.value.has(key) && !limited.value.has(parentOf(key) ?? ''))
      .filter(([key]) => !flexible.value || flexible.value.has(parentOf(key) ?? key))
      .map(([key, history]) => ({
        key,
        name: categoryKeyLabel(key, categories.data.value, t),
        usual: usualLimit(usualOf(history)),
      }))
      .filter((row) => row.usual > 0)
      .sort((left, right) => right.usual - left.usual)
      .slice(0, OFFERED)
    if (wanted && !limited.value.has(wanted) && !rows.some((row) => row.key === wanted)) {
      rows.push({ key: wanted, name: categoryKeyLabel(wanted, categories.data.value, t), usual: 0 })
    }
    return rows
  })

  const usualOfCategory = (key: string | null) => {
    const history = key ? histories.value.get(key) : undefined
    return history && history.average > 0 ? limitFromHistory(history.average) : null
  }

  return {
    budgets,
    rows,
    totalRow,
    suggestedTotal,
    calendar,
    limits,
    currency,
    histories,
    formula,
    free,
    pace,
    withoutLimit,
    usualOfCategory,
    categoryOf,
  }
}
