import { type Ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTxResult } from '@/widgets/tx-result'
import { isFilterResult, resultPeriod, useFilterChips } from '@/features/transaction-filter'
import { formatMonthKey } from '@/shared/lib/format'

/** The first and the last day of a `YYYY-MM` month. */
export function monthDays(key: string): { from: string; to: string } {
  const [year, month] = key.split('-').map(Number)
  const last = new Date(year, month, 0).getDate()
  return { from: `${key}-01`, to: `${key}-${String(last).padStart(2, '0')}` }
}

/**
 * A result of the list (boards 437954, 409005, 409535). A search keeps the flat list under its count and
 * sum; conditions without a search draw the chart by month, the list by month and, on a computer, the
 * «Выборка» beside it. A bar leads to its month in the list, a month's «›» narrows the period to it.
 */
export function useOpsResult(filter: Ref<TxFilter>, fxPerUsd: () => string | undefined) {
  const { locale } = useI18n()
  const chipsOf = useFilterChips()
  const result = computed(() => isFilterResult(filter.value))
  const chart = computed(() => result.value && !filter.value.text?.trim())
  const data = useTxResult(filter, () => result.value, fxPerUsd)

  /** «такси»: what narrowed it but the period (it has its own place), a category read as a word. */
  const conditions = computed(() =>
    chipsOf(filter.value)
      .filter((chip) => chip.key !== 'period')
      .map((chip) => (chip.key === 'category' && locale.value === 'ru' ? chip.label.toLowerCase() : chip.label))
      .join(', '),
  )
  /** «2026» of a computer's title; a month by its name; nothing for a range or all time. */
  const period = computed(() => {
    const value = resultPeriod(filter.value)
    if (value.kind === 'year') return value.year
    if (value.kind === 'month')
      return formatMonthKey(value.month, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')
    return null
  })

  function openMonth(key: string) {
    filter.value = { ...filter.value, ...monthDays(key) }
  }
  /** The month's card when its rows are loaded, else the month itself. */
  function pickMonth(key: string) {
    const card = document.querySelector(`[data-tx-month="${key}"]`)
    if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' })
    else openMonth(key)
  }

  return { result, chart, stats: data.stats, sum: data.sum, conditions, period, openMonth, pickMonth }
}
