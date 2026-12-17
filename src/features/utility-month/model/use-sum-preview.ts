import { computed } from 'vue'
import { refDebounced } from '@vueuse/core'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

export interface SumPreviewInput {
  itemId: () => string
  period: () => string
  /** The amount typed by hand. */
  amount: () => string
  /** The month's own formula typed in the sheet; `null` = the rate's. */
  formula: () => string | null
  enabled: () => boolean
}

/** What the typed sum would give as a reading (`preview_utility_from_sum`, nothing is written); debounced, the last answer stays while the next one comes. */
export function useSumPreview(input: SumPreviewInput) {
  const amount = refDebounced(computed(input.amount), 400)
  const formula = refDebounced(computed(input.formula), 400)
  const query = useQuery({
    queryKey: computed(() => ['utility-from-sum', input.itemId(), input.period(), amount.value, formula.value]),
    queryFn: () =>
      call<UtilityFromSumPreview>('preview_utility_from_sum', {
        itemId: input.itemId(),
        period: input.period(),
        amount: amount.value,
        formula: formula.value,
      }),
    enabled: computed(() => input.enabled() && Number(amount.value) > 0),
    placeholderData: keepPreviousData,
  })
  return computed(() => (input.enabled() ? query.data.value : undefined))
}
