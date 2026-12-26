import { type Ref, computed } from 'vue'
import { useQueries } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { EXCHANGE_KEY_STATUS_KEY } from './use-exchange-connection'

/**
 * How many of the given exchange wallets have an API key stored (the same status query a wallet's own card reads, so
 * the answer is shared). A wallet connected only by its key still counts as connected, with no address behind it.
 */
export function useConnectedExchanges(storeIds: Ref<string[]>) {
  const results = useQueries({
    queries: computed(() =>
      storeIds.value.map((storeId) => ({
        queryKey: [EXCHANGE_KEY_STATUS_KEY, storeId],
        queryFn: () => call<ExchangeKeyStatus>('exchange_key_status', { input: { store_id: storeId } }),
      })),
    ),
  })
  return computed(() => results.value.filter((result) => result.data?.configured === true).length)
}
