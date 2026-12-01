import { type Ref, computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

export const EXCHANGE_KEY_STATUS_KEY = 'bybit-key-status'
export const IMPORT_RUNS_KEY = 'import-runs'

/**
 * Where an exchange wallet's Bybit connection stands: whether a key is stored here (and its masked hint), whether Bybit
 * confirmed it read-only, and the last syncs. The secret never reaches the screen.
 */
export function useExchangeConnection(storeId: Ref<string>) {
  const status = useQuery({
    // no placeholder: another exchange's key
    queryKey: computed(() => [EXCHANGE_KEY_STATUS_KEY, storeId.value]),
    queryFn: () => call<ExchangeKeyStatus>('exchange_key_status', { input: { store_id: storeId.value } }),
  })
  const keyState = useQuery({
    // no placeholder: another exchange's key
    queryKey: computed(() => ['exchange-key-state', storeId.value]),
    queryFn: () => call<ExchangeKeyState>('read_exchange_key_state', { input: { store_id: storeId.value } }),
  })
  const runs = useQuery({
    // no placeholder: another exchange's runs
    queryKey: computed(() => [IMPORT_RUNS_KEY, storeId.value]),
    queryFn: () => call<ImportRun[]>('list_import_runs', { storeId: storeId.value }),
  })
  return {
    loading: computed(() => status.isPending.value || runs.isPending.value),
    connected: computed(() => status.data.value?.configured === true),
    hint: computed(() => status.data.value?.hint ?? ''),
    notVerified: computed(() => keyState.data.value === 'not_verified'),
    lastRun: computed(() => runs.data.value?.[0] ?? null),
  }
}
