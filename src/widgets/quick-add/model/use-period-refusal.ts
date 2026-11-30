import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { periodRefusalKey } from '@/entities/operation-period'
import { MAX_PERIOD_DAYS } from '@/shared/lib/limits'

/**
 * A save the core refused for the period or the distribution, as the message under «За что» (rule 13) instead of only
 * the generic alert. A changed period clears it until the next refusal.
 */
export function usePeriodRefusal(error: MaybeRefOrGetter<unknown>, period: MaybeRefOrGetter<OpPeriod | null>) {
  const { t } = useI18n()
  const dismissed = ref(false)
  watch(
    () => toValue(error),
    () => (dismissed.value = false),
  )
  watch(
    () => toValue(period),
    () => (dismissed.value = true),
    { deep: true },
  )
  return computed(() => {
    const key = dismissed.value ? null : periodRefusalKey(toValue(error))
    return key ? t(key, { max: MAX_PERIOD_DAYS }) : null
  })
}
