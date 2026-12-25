import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useReportBasisStore } from '@/shared/store'

import type { CategoryFilter } from '../lib/review-categories'
import type { ReportPick, ReportPickHost } from '../lib/report-panel'
import {
  monthsOfReview,
  parsePeriod,
  periodQuery,
  periodRange,
  previousRange,
  readUntil,
  type ReviewPeriod,
} from '../lib/review-period'
import { useBudgetMonth } from './use-budget-month'
import { type ReviewBlock, useReviewQueries } from './use-review-queries'

/** The blocks at the top of the page: asked for at once, the rest once they are seen. */
const AT_ONCE: readonly ReviewBlock[] = ['todo', 'figures', 'months']

/**
 * «Итоги» (`/money/review`, budget v2, S4): the anchor month in `?month=`, the period chip in `?period=`
 * (month / quarter / year; none = the month), the queries of the blocks R1–R9, each started once its block is seen,
 * and the selection a month row or a category opens in the page's panel (a sheet on a phone).
 */
export function useReview() {
  const route = useRoute()
  const router = useRouter()
  const budget = useBudgetMonth()
  const reading = useReportBasisStore()
  const month = budget.month
  const period = computed(() => parsePeriod(route.query.period))
  const range = computed(() => periodRange(month.value, period.value))
  const previous = computed(() => previousRange(month.value, period.value))
  const months = computed(() => monthsOfReview(month.value, period.value))
  const until = computed(() => readUntil(range.value, budget.now))

  function setPeriod(kind: ReviewPeriod) {
    if (kind === period.value) return
    const { period: _shown, ...rest } = route.query
    void router.replace({ query: { ...rest, ...periodQuery(kind) } })
  }

  const seen = shallowRef<ReadonlySet<ReviewBlock>>(new Set(AT_ONCE))
  const see = (block: ReviewBlock) => {
    if (!seen.value.has(block)) seen.value = new Set([...seen.value, block])
  }
  const on = (...blocks: ReviewBlock[]) => computed(() => blocks.some((block) => seen.value.has(block)))

  /** The filter of the categories blocks R4 and R5: all, the mandatory or the flexible ones. */
  const categoryFilter = ref<CategoryFilter>('all')

  const data = useReviewQueries({ month, range, previous, months, on })

  /** What the page's panel shows: a month of R3 or a category of R4/R5; none until one is picked. */
  const selection = ref<ReportPick | null>(null)
  watch([month, period, () => reading.basis], () => (selection.value = null))
  const unpick = () => (selection.value = null)
  const panel: ReportPickHost = {
    selection: computed(() => selection.value),
    unpick,
    first: computed(() => range.value.from),
    month: until,
  }

  return {
    budget,
    month,
    now: budget.now,
    period,
    setPeriod,
    range,
    previous,
    months,
    until,
    basis: computed(() => reading.basis),
    see,
    categoryFilter,
    ...data,
    panel,
    pickMonth: (key: string) => (selection.value = { kind: 'month', month: key }),
    pickCategory: (key: string) => (selection.value = { kind: 'category', key }),
    unpick,
  }
}

export type ReviewScreen = ReturnType<typeof useReview>
