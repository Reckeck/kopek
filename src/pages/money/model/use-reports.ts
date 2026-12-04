import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useReport } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { dayKey, shiftMonth } from '@/shared/lib/period'
import { useReportBasisStore } from '@/shared/store'

import { compareView, flowView, inflationView, reportTab, spendingShares, yearView } from '../lib/reports-view'
import { useBudgetMonth } from './use-budget-month'

const MONTHS_SHOWN = 12

/**
 * «Отчёты» of a Budget month (`/money/reports/:kind?`, the month in `?month=`): the tab's report only — every other tab
 * waits until it is opened. Flow and inflation read the 12 months ending in the month, the year tab the month's year,
 * the categories the month itself; «Сравнить» has no report of its own: it lays the month's days over the month
 * before's, which the calendar already counts.
 */
export function useReports() {
  const route = useRoute()
  const budget = useBudgetMonth()
  const reading = useReportBasisStore()
  const tab = computed(() => reportTab(route.params.kind))
  const month = budget.month
  const previous = computed(() => shiftMonth(month.value, -1))
  const filterOf = (from: string, year: number | null = null): ReportFilter => ({
    scope: { store_ids: [], include_children: true },
    from,
    to: month.value,
    year,
    currency: null,
    real_terms: false,
    basis: reading.basis,
  })
  const on = (wanted: ReturnType<typeof reportTab>) => computed(() => tab.value === wanted)
  const first = computed(() => shiftMonth(month.value, 1 - MONTHS_SHOWN))

  const flow = useReport('cashflow', () => filterOf(first.value), { enabled: on('flow') })
  const year = useReport('year', () => filterOf(`${month.value.slice(0, 4)}-01`, Number(month.value.slice(0, 4))), {
    enabled: on('year'),
  })
  const categories = useReport('categories', () => filterOf(month.value), { enabled: on('categories') })
  const inflation = useReport('inflation', () => filterOf(first.value), { enabled: on('inflation') })
  const calendarOf = (key: () => string) =>
    useQuery({
      queryKey: computed(() => ['calendar', key()]),
      placeholderData: keepPreviousData,
      enabled: on('compare'),
      queryFn: () => call<CalendarMonth>('get_calendar', { month: key() }),
    })
  const current = calendarOf(() => month.value)
  const before = calendarOf(() => previous.value)

  const flowData = computed(() => (flow.data.value && 'cashflow' in flow.data.value ? flow.data.value.cashflow : null))
  const yearData = computed(() => (year.data.value && 'year' in year.data.value ? year.data.value.year : null))
  const categoriesData = computed(() =>
    categories.data.value && 'categories' in categories.data.value ? categories.data.value.categories : null,
  )
  const inflationData = computed(() =>
    inflation.data.value && 'inflation' in inflation.data.value ? inflation.data.value.inflation : null,
  )

  return {
    budget,
    tab,
    month,
    previous,
    queries: { flow, year, categories, inflation, compare: current, before },
    flow: computed(() => flowView(flowData.value)),
    flowInsights: computed(() => flowData.value?.meta.insights),
    year: computed(() => yearView(yearData.value)),
    categories: computed(() => spendingShares(categoriesData.value)),
    inflation: computed(() => inflationView(inflationData.value)),
    compare: computed(() => compareView(current.data.value, before.data.value, dayKey())),
    currency: computed(
      () =>
        (tab.value === 'flow' && flowData.value?.meta.currency) ||
        (tab.value === 'year' && yearData.value?.meta.currency) ||
        (tab.value === 'categories' && categoriesData.value?.meta.currency) ||
        (tab.value === 'inflation' && inflationData.value?.meta.currency) ||
        current.data.value?.currency ||
        '',
    ),
  }
}

export type ReportsScreen = ReturnType<typeof useReports>
