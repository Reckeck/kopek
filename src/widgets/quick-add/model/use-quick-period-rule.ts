import { computed, type Ref, watch } from 'vue'

import { categoryPeriodRule, useResolvedPeriod } from '@/entities/operation-period'
import { hasPeriod, type QuickFormState } from '@/features/transaction-create'
import { useCategories } from '@/shared/api/queries'
import { localDay } from '@/shared/lib/datetime'

/**
 * The chip of a new income or expense shows what the core will give it (B3, core D3): the rule of its main category
 * resolved on the money date (`resolve_period_rule`). A period the user picked or removed (`periodOwn`) is left alone.
 */
export function useQuickPeriodRule(form: Ref<QuickFormState>) {
  const categories = useCategories()
  const moneyDate = computed(() => (form.value.timestamp ? form.value.timestamp.slice(0, 10) : localDay()))
  const rule = computed(() =>
    form.value.periodOwn || !hasPeriod(form.value.kind)
      ? null
      : categoryPeriodRule(form.value.categories, categories.data.value),
  )
  const resolved = useResolvedPeriod(rule, moneyDate)
  watch(
    [rule, resolved.data, resolved.isPlaceholderData],
    ([current, period, stale]) => {
      if (form.value.periodOwn) return
      if (!current) form.value.period = null
      else if (period && !stale) form.value.period = period
    },
    { immediate: true },
  )
  return { moneyDate }
}
