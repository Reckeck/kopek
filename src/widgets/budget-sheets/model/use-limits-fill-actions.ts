import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CategoryHistory, type LimitsFillSource, limitsFill, useLimitsFill } from '@/features/budget-edit'
import { shiftMonth } from '@/shared/lib/period'

/**
 * The sheet's footer: set every monthly limit as last month spent or by the three months' average. A button with
 * nothing to change (no history, every limit already at that sum) stays off.
 */
export function useLimitsFillActions(
  month: MaybeRefOrGetter<string>,
  budgets: MaybeRefOrGetter<readonly Budget[]>,
  histories: MaybeRefOrGetter<ReadonlyMap<string, CategoryHistory>>,
) {
  const { t } = useI18n()
  const fill = useLimitsFill()
  const previous = computed(() => t(`limitEditor.like.${Number(shiftMonth(toValue(month), -1).slice(5, 7))}`))
  const fills = (source: LimitsFillSource) => limitsFill(toValue(budgets), toValue(histories), source)
  const idle = computed(() => ({ last: !fills('last').length, average: !fills('average').length }))
  function apply(source: LimitsFillSource) {
    fill.mutate({ fills: fills(source), label: source === 'last' ? previous.value : t('limitsFill.average') })
  }
  return { previous, idle, apply, pending: fill.isPending }
}
