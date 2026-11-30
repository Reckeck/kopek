import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { type ExchangeDraft, similarExchange } from '../lib/similar-exchange'

interface SimilarRequest extends ExchangeDraft {
  /** Whether the form is an exchange now. */
  exchange: boolean
  /** The form's moment, `YYYY-MM-DDTHH:mm` local: its day is looked at. */
  timestamp: string
}

/** The stored exchange of the form's day that the one being typed looks like (Q124); a hint, never a block. */
export function useSimilarExchange(request: MaybeRefOrGetter<SimilarRequest>) {
  const day = computed(() => toValue(request).timestamp.slice(0, 10))
  const enabled = computed(() => {
    const { exchange, storeId, toAmount } = toValue(request)
    return exchange && Boolean(storeId && toAmount && day.value)
  })
  // Under `transactions`: every save invalidates it, so the exchange just saved is seen by the next one.
  const sameDay = useQuery({
    queryKey: computed(() => ['transactions', 'similar-exchange', day.value]),
    queryFn: () =>
      call<Transaction[]>('list_transactions', {
        filter: emptyTxFilter({ kinds: ['convert'], from: day.value, to: day.value }),
      }),
    placeholderData: keepPreviousData,
    enabled,
  })
  // The previous day's list stays on screen while the new one loads (rule 17), but is never matched against.
  return computed(() =>
    enabled.value && !sameDay.isPlaceholderData.value
      ? similarExchange(toValue(request), sameDay.data.value ?? [])
      : null,
  )
}
