import { type ComputedRef, computed, ref } from 'vue'

import { useTaxBoard, useTaxSettings } from '@/features/tax-settings-edit'
import { usePersonalInflation, useProducts } from '@/entities/product'
import { useBudgetActions, useCapitalChange, useReport, useSpendingByAccount } from '@/entities/report'
import { useTaxesPaid } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { useModule } from '@/shared/lib/modules'
import { shiftMonth } from '@/shared/lib/period'
import { useReportBasisStore } from '@/shared/store'

import type { MonthReports } from '../lib/month-compare'
import type { ReviewRange } from '../lib/review-period'
import { inflationOffered } from '../lib/reports-view'
import { isEntrepreneur } from '../lib/review-capital'

/** The blocks of «Итоги», top to bottom (budget v2, R1–R9): each block's data is asked for once the block is seen. */
export const REVIEW_BLOCKS = [
  'todo',
  'figures',
  'months',
  'where',
  'changes',
  'compare',
  'accounts',
  'capital',
  'inflation',
] as const
export type ReviewBlock = (typeof REVIEW_BLOCKS)[number]

/** What the queries of «Итоги» read: the anchor month, the period, the one before it and the «по месяцам» months. */
export interface ReviewPeriodRefs {
  month: ComputedRef<string>
  range: ComputedRef<ReviewRange>
  previous: ComputedRef<ReviewRange>
  months: ComputedRef<string[]>
  /** Whether a block has been seen: its queries run from then on. */
  on: (...blocks: ReviewBlock[]) => ComputedRef<boolean>
}

const EVERYTHING: StoreScope = { store_ids: [], include_children: true }

type Query<T> = { data: { value: T | undefined } }
const cashflowOf = (query: Query<AnalyticsReport>) =>
  computed(() => {
    const data = query.data.value
    return data && 'cashflow' in data ? data.cashflow : null
  })
const categoriesOf = (query: Query<AnalyticsReport>) =>
  computed(() => {
    const data = query.data.value
    return data && 'categories' in data ? data.categories : null
  })
const inflationOf = (query: Query<AnalyticsReport>) =>
  computed(() => {
    const data = query.data.value
    return data && 'inflation' in data ? data.inflation : null
  })

/** «Сравнить месяцы» (R6): the two months picked (A, then B); until one is, the month before the anchor and the anchor. */
function useCompareMonths(month: ComputedRef<string>) {
  const pickedA = ref<string | null>(null)
  const pickedB = ref<string | null>(null)
  const first = computed(() => pickedA.value ?? shiftMonth(month.value, -1))
  const second = computed(() => pickedB.value ?? month.value)
  const pick = (which: 'first' | 'second', value: string) => {
    if (which === 'first') pickedA.value = value
    else pickedB.value = value
  }
  return { first, second, pick }
}

/**
 * Every query of «Итоги» (budget v2): the to-do of the anchor month, the cash flow of the period and of its months,
 * the categories of the period and of the one before it, the two compared months, the accounts, the capital and the
 * taxes of the period, the personal inflation. A block's queries wait until the block is seen (`on`).
 */
export function useReviewQueries(period: ReviewPeriodRefs) {
  const reading = useReportBasisStore()
  const filter = (from: string, to: string): ReportFilter => ({
    scope: EVERYTHING,
    from,
    to,
    year: null,
    currency: null,
    real_terms: false,
    basis: reading.basis,
  })
  const ofPeriod = () => filter(period.range.value.from, period.range.value.to)
  const ofMonths = () => filter(period.months.value[0], period.months.value[period.months.value.length - 1])

  const actions = useBudgetActions(period.month)
  const figures = useReport('cashflow', ofPeriod, { enabled: period.on('figures') })
  const months = useReport('cashflow', ofMonths, { enabled: period.on('months') })
  const categories = useReport('categories', ofPeriod, { enabled: period.on('where', 'changes') })
  const previousCategories = useReport(
    'categories',
    () => filter(period.previous.value.from, period.previous.value.to),
    { enabled: period.on('changes') },
  )

  const compare = useCompareMonths(period.month)
  const onCompare = period.on('compare')
  const single = (month: ComputedRef<string>) => () => filter(month.value, month.value)
  const compareQueries = {
    firstCategories: useReport('categories', single(compare.first), { enabled: onCompare }),
    firstCashflow: useReport('cashflow', single(compare.first), { enabled: onCompare }),
    secondCategories: useReport('categories', single(compare.second), { enabled: onCompare }),
    secondCashflow: useReport('cashflow', single(compare.second), { enabled: onCompare }),
  }
  const firstReports = {
    categories: categoriesOf(compareQueries.firstCategories),
    cashflow: cashflowOf(compareQueries.firstCashflow),
  }
  const secondReports = {
    categories: categoriesOf(compareQueries.secondCategories),
    cashflow: cashflowOf(compareQueries.secondCashflow),
  }
  const asMonthReports = (reports: typeof firstReports) =>
    computed((): MonthReports => ({ categories: reports.categories.value, cashflow: reports.cashflow.value }))

  const firstDay = computed(() => period.range.value.firstDay)
  const lastDay = computed(() => period.range.value.lastDay)
  const onCapital = period.on('capital')
  const accounts = useSpendingByAccount(
    () => period.range.value.from,
    () => period.range.value.to,
    period.on('accounts'),
  )
  const capital = useCapitalChange(firstDay, lastDay, onCapital)
  const taxSettings = useTaxSettings()
  const business = useModule('business')
  const entrepreneur = computed(() => isEntrepreneur(business.on.value, taxSettings.data.value?.settings))
  const onTaxes = computed(() => onCapital.value && entrepreneur.value)
  const taxesPaid = useTaxesPaid(firstDay, lastDay, onTaxes)
  const taxBoard = useTaxBoard(onTaxes, () => Number(period.range.value.to.slice(0, 4)))

  const areas = useAreas()
  const advanced = computed(() => areas.on.value.advanced)
  const products = useProducts()
  const offered = computed(() =>
    inflationOffered(areas.known.value ? advanced.value : null, products.data.value?.length ?? null),
  )
  const onInflation = period.on('inflation')
  const personal = usePersonalInflation(period.month, () => onInflation.value && offered.value === true)
  const inflation = useReport('inflation', ofMonths, { enabled: () => onInflation.value && advanced.value })

  return {
    queries: {
      actions,
      figures,
      months,
      categories,
      previousCategories,
      ...compareQueries,
      accounts,
      capital,
      taxesPaid,
      taxBoard,
      entrepreneur,
      personal,
      inflation,
    },
    /** The reports' own parts, `null` until they come. */
    periodFlow: cashflowOf(figures),
    monthsFlow: cashflowOf(months),
    periodCategories: categoriesOf(categories),
    previousCategories: categoriesOf(previousCategories),
    inflationReport: inflationOf(inflation),
    compare: {
      first: compare.first,
      second: compare.second,
      pick: compare.pick,
      firstReports: asMonthReports(firstReports),
      secondReports: asMonthReports(secondReports),
    },
    advanced,
    /** `null` while the level or the products are not known yet. */
    inflationOffered: offered,
  }
}
