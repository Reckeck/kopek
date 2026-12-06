import { type InjectionKey, type Ref, computed, inject, provide } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { MONTH_FLOW_KEY, useMonthFlow } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { type ReportBasis, useReportBasisStore } from '@/shared/store'

import { type BasisDiff, basisDiff } from '../lib/basis-diff'

const BASIS_DIFF: InjectionKey<Ref<BasisDiff | null>> = Symbol('basis-diff')

/**
 * The shown month under the other reading, to say what the switch changes (budget rework W3c). The second read has
 * the page's own query key, so after a flip both readings come from the cache. Null until both have landed for the
 * shown month.
 */
export function provideBasisDiff(month: Ref<string>) {
  const reading = useReportBasisStore()
  const otherBasis = computed<ReportBasis>(() => (reading.basis === 'period' ? 'money_date' : 'period'))
  const shown = useMonthFlow(month)
  const other = useQuery({
    // no placeholder: another month's reading must not be compared with this month's
    queryKey: computed(() => [...MONTH_FLOW_KEY, month.value, otherBasis.value]),
    queryFn: () => call<MonthFlow>('get_month_flow', { month: month.value, basis: otherBasis.value }),
  })
  const diff = computed(() => {
    const mine = shown.data.value
    const theirs = other.data.value
    if (!mine || !theirs || shown.isPlaceholderData.value || mine.month !== month.value || theirs.month !== month.value)
      return null
    return basisDiff(mine, theirs)
  })
  provide(BASIS_DIFF, diff)
  return { diff, otherBasis }
}

/** The difference the page provided; null outside «Месяц» or while it loads. */
export function useBasisDiff(): Ref<BasisDiff | null> {
  return inject(
    BASIS_DIFF,
    computed(() => null),
  )
}
