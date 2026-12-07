import { type InjectionKey, type Ref, computed, inject, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { MONTH_FLOW_KEY, useMonthFlow } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { formatMonthKey, formatMonthOf } from '@/shared/lib/format'
import { type ReportBasis, useReportBasisStore } from '@/shared/store'

import { type BasisDiff, basisDiff } from '../lib/basis-diff'
import { type BasisMark, basisMarks } from '../lib/basis-marks'

const BASIS_DIFF: InjectionKey<Ref<BasisDiff | null>> = Symbol('basis-diff')
const BASIS_MARKS: InjectionKey<Ref<Record<string, string>>> = Symbol('basis-marks')

/**
 * The shown month under the other reading, to say what the switch changes (budget rework W3c). The second read has
 * the page's own query key, so after a flip both readings come from the cache. Null until both have landed for the
 * shown month.
 */
export function provideBasisDiff(month: Ref<string>) {
  const { t } = useI18n()
  const reading = useReportBasisStore()
  const otherBasis = computed<ReportBasis>(() => (reading.basis === 'period' ? 'money_date' : 'period'))
  const shown = useMonthFlow(month)
  const other = useQuery({
    // no placeholder: another month's reading must not be compared with this month's
    queryKey: computed(() => [...MONTH_FLOW_KEY, month.value, otherBasis.value]),
    queryFn: () => call<MonthFlow>('get_month_flow', { month: month.value, basis: otherBasis.value }),
  })
  /** The other reading has landed once: the page waits for it so the note under the month bar does not push it down. */
  const loaded = ref(false)
  watch(
    () => other.data.value,
    (data) => {
      if (data) loaded.value = true
    },
    { immediate: true },
  )
  const diff = computed(() => {
    const mine = shown.data.value
    const theirs = other.data.value
    if (!mine || !theirs || shown.isPlaceholderData.value || mine.month !== month.value || theirs.month !== month.value)
      return null
    return basisDiff(mine, theirs)
  })
  const markText = (mark: BasisMark) => {
    if (mark.until) {
      const short = (key: string) => formatMonthKey(key, { month: 'short' })
      return t('reportBasis.mark.forRange', { from: short(mark.month), to: short(mark.until) })
    }
    const month = mark.kind === 'from' ? formatMonthOf(mark.month) : formatMonthKey(mark.month, { month: 'long' })
    return t(`reportBasis.mark.${mark.kind}`, { month })
  }
  /** Operation id → «из ноября» / «за январь» / «часть за декабрь», for the operations the shown reading moves. */
  const marks = computed(() => {
    const found = basisMarks(diff.value?.moved ?? [], month.value, reading.basis)
    return Object.fromEntries(Object.entries(found).map(([id, mark]) => [id, markText(mark)]))
  })
  /**
   * Both readings give the shown month the same numbers, so the switch has nothing to change. Kept from the last month
   * that landed while the next one loads, so the chip does not blink on every step; hidden until the first answer.
   */
  const oneReading = ref(true)
  watch(
    diff,
    (found) => {
      if (found) oneReading.value = found.same
    },
    { immediate: true },
  )
  provide(BASIS_DIFF, diff)
  provide(BASIS_MARKS, marks)
  return { diff, otherBasis, marks, loaded, oneReading }
}

/** The marks of the operations the reading counts apart from their own month; empty outside «Месяц». */
export function useBasisMarks(): Ref<Record<string, string>> {
  return inject(
    BASIS_MARKS,
    computed(() => ({})),
  )
}

/** The difference the page provided; null outside «Месяц» or while it loads. */
export function useBasisDiff(): Ref<BasisDiff | null> {
  return inject(
    BASIS_DIFF,
    computed(() => null),
  )
}
