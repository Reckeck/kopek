import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { cryptoOperationDetailKey } from './keys'

/** One operation with everything its card shows, for `useQuery` and for a one-off `fetchQuery`. */
export const cryptoOperationQuery = (id: string) => ({
  queryKey: cryptoOperationDetailKey(id, false),
  queryFn: () => call<CryptoOperationDetail>('crypto_operation_detail', { input: { id, with_candidates: false } }),
})

/**
 * The operation at `id`. While another id loads, nothing of the previous one is shown as its own: the previous figures
 * stay only through a refresh of the same operation.
 */
export function useCryptoOperation(id: MaybeRefOrGetter<string>) {
  return useQuery(
    computed(() => ({ ...cryptoOperationQuery(toValue(id)), enabled: Boolean(toValue(id)), retry: false })),
  )
}
