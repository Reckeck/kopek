import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { usePersonalInflation, useProducts } from '@/entities/product'
import { useReport } from '@/entities/report'
import { useAreas } from '@/shared/lib/areas'
import { shiftMonth } from '@/shared/lib/period'
import { useReportBasisStore } from '@/shared/store'

import { categoryTrends } from '../lib/category-trend'
import { flowReport, pickedMonth } from '../lib/report-flow'
import { type ReportPick, pickShown } from '../lib/report-panel'
import { inflationOffered, inflationView, reportKinds, reportTab } from '../lib/reports-view'
import { useBudgetMonth } from './use-budget-month'

const MONTHS_SHOWN = 12

/**
 * «Отчёты» of a Budget month (`/money/reports/:kind?`, the month in `?month=`; budget rework W6): the open report
 * only — the others wait until they are opened. Every report reads the 12 months ending in the shown one, by the
 * reading of the bar («По периоду ▾»): «Поток» answers whether a month makes ends meet, «Категории» what grows,
 * «Инфляция» how the prices of the user's own products moved (purchase-items W3) and, at the advanced level, what the
 * capital is worth in today's money.
 */
export function useReports() {
  const route = useRoute()
  const budget = useBudgetMonth()
  const reading = useReportBasisStore()
  const areas = useAreas()
  const advanced = computed(() => areas.on.value.advanced)
  const products = useProducts()
  const offered = computed(() =>
    inflationOffered(areas.known.value ? advanced.value : null, products.data.value?.length ?? null),
  )
  const tab = computed(() => reportTab(route.params.kind, offered.value))
  const kinds = computed(() => reportKinds(offered.value, tab.value))
  const month = budget.month
  const first = computed(() => shiftMonth(month.value, 1 - MONTHS_SHOWN))
  const filter = (): ReportFilter => ({
    scope: { store_ids: [], include_children: true },
    from: first.value,
    to: month.value,
    year: null,
    currency: null,
    real_terms: false,
    basis: reading.basis,
  })
  const on = (wanted: ReturnType<typeof reportTab>) => computed(() => tab.value === wanted)

  const flow = useReport('cashflow', filter, { enabled: on('flow') })
  const categories = useReport('categories', filter, { enabled: on('categories') })
  const inflation = useReport('inflation', filter, {
    enabled: computed(() => advanced.value && tab.value === 'inflation'),
  })
  const personal = usePersonalInflation(month, on('inflation'))

  const flowData = computed(() => (flow.data.value && 'cashflow' in flow.data.value ? flow.data.value.cashflow : null))
  const categoriesData = computed(() =>
    categories.data.value && 'categories' in categories.data.value ? categories.data.value.categories : null,
  )
  const inflationData = computed(() =>
    inflation.data.value && 'inflation' in inflation.data.value ? inflation.data.value.inflation : null,
  )
  const flowView = computed(() => flowReport(flowData.value))
  /** The month picked on the «Поток» chart or in its table; the shown month until one is. */
  const picked = ref<string | null>(null)
  /** What the page's panel shows: the month or the category the user selected (W7); none until one is. */
  const selection = ref<ReportPick | null>(null)
  watch([month, () => reading.basis], () => (selection.value = null))

  return {
    budget,
    kinds,
    tab,
    month,
    first,
    /** The first month the head names: a change of prices is measured from the month before the twelve. */
    shownFrom: computed(() => (tab.value === 'inflation' ? shiftMonth(first.value, -1) : first.value)),
    advanced,
    basis: computed(() => reading.basis),
    queries: { flow, categories, inflation, personal },
    personal: computed(() => personal.data.value ?? null),
    flow: flowView,
    picked: computed(() => pickedMonth(flowView.value, picked.value)),
    pick: (key: string) => {
      picked.value = key
      selection.value = { kind: 'month', month: key }
    },
    pickCategory: (key: string) => (selection.value = { kind: 'category', key }),
    selection: computed(() => pickShown(selection.value, tab.value)),
    unpick: () => (selection.value = null),
    /** Operations of the report's months left out of its sums for want of a rate. */
    skipped: computed(() =>
      tab.value === 'flow'
        ? (flowData.value?.shape.skipped_no_rate ?? 0)
        : tab.value === 'categories'
          ? (categoriesData.value?.unpriced.count ?? 0)
          : 0,
    ),
    categories: computed(() => categoryTrends(categoriesData.value)),
    categoryMonths: computed(() => categoriesData.value?.meta.months ?? []),
    inflation: computed(() => inflationView(inflationData.value)),
    currency: computed(
      () =>
        (tab.value === 'flow' && flowData.value?.meta.currency) ||
        (tab.value === 'categories' && categoriesData.value?.meta.currency) ||
        (tab.value === 'inflation' && inflationData.value?.meta.currency) ||
        '',
    ),
  }
}

export type ReportsScreen = ReturnType<typeof useReports>
