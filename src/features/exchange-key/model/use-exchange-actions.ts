import type { Ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { CRYPTO_OPERATIONS_KEY } from '@/entities/crypto-tx'
import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import { EXCHANGE_KEY_STATUS_KEY, IMPORT_RUNS_KEY } from './use-exchange-connection'

/** Everything a sync can change. */
const SYNC_KEYS: ReadonlyArray<readonly unknown[]> = [
  CRYPTO_OPERATIONS_KEY,
  [IMPORT_RUNS_KEY],
  ['imported-transactions'],
  ['bybit-balances'],
  ...LEDGER_KEYS,
  ...PLANNING_KEYS,
]

/**
 * «Импортировать сейчас» and «Отключить» of one exchange wallet. Since spec E7 a record the exchange reports becomes an
 * operation of the crypto section at once: there is nothing staged to accept or reject afterwards.
 */
export function useExchangeActions(storeId: Ref<string>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refreshAll = (keys: ReadonlyArray<readonly unknown[]>) =>
    Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))

  const syncNow = useMutation({
    mutationFn: () => call<ImportBybitHistoryOutput>('import_bybit_history', { input: { store_id: storeId.value } }),
    onSuccess: async (result) => {
      await refreshAll(SYNC_KEYS)
      if (result.notice) notify.warning(`import.notice.${result.notice}`)
    },
    meta: {
      error: 'import.notice.unreachable',
      // A notice (no key, unreachable) is a warning of its own, not a success.
      success: (data) => {
        const result = data as ImportBybitHistoryOutput
        if (result.notice) return ''
        return {
          text: t('import.synced'),
          description: t('cryptoTrack.legacy.syncedDetail', {
            recorded: result.run?.confirmed ?? 0,
            known: result.run?.known ?? 0,
          }),
        }
      },
    },
  })

  /** Forgets the key on this device; the wallet, its operations and the sub-accounts stay, a new key connects it again. */
  const disconnect = useMutation({
    mutationFn: () => call<ExchangeKeyStatus>('clear_exchange_key', { input: { store_id: storeId.value } }),
    onSuccess: () => refreshAll([[EXCHANGE_KEY_STATUS_KEY], ['exchange-key-state']]),
    meta: { success: 'wallet.bybit.keyRemoved', error: 'wallet.bybit.keyRemoveFailed' },
  })

  return { syncNow, disconnect }
}
