import type { Ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'

import { EXCHANGE_KEY_STATUS_KEY } from './use-exchange-connection'

/**
 * Stores a read-only Bybit key for an exchange wallet. The backend asks Bybit for the key's rights first (that is the
 * connection test): a key that can trade or withdraw, or one Bybit rejects, is refused with a code the form shows
 * under the key field. Then the wallet gets the sub-accounts Bybit shows in use.
 */
export function useExchangeConnect(storeId: Ref<string>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { apiKey: string; apiSecret: string }) => {
      await call<ExchangeKeyStatus>('set_exchange_key', {
        input: { store_id: storeId.value, api_key: input.apiKey, api_secret: input.apiSecret },
      })
      const ids = await call<string[]>('create_bybit_accounts', {
        input: {
          store_id: storeId.value,
          funding_name: t('subType.funding'),
          unified_name: t('subType.unified'),
          earn_name: t('subType.earn'),
          detect: true,
        } satisfies CreateBybitAccountsInput,
      })
      return ids.length
    },
    onSuccess: () => {
      for (const queryKey of [[EXCHANGE_KEY_STATUS_KEY], ['exchange-key-state'], STORE_TREE_QUERY_KEY, ...LEDGER_KEYS])
        void queryClient.invalidateQueries({ queryKey })
    },
    meta: {
      success: (count) => ({
        text: t('wallet.bybit.keySaved'),
        description: t('wallet.bybit.accountsReady', { count }),
      }),
      silent: 'a refusal of the key is shown under its field by the dialog; any other error by its onError',
    },
  })
}
