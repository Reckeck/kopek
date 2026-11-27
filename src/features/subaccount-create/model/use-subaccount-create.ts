import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

import { subAccountTemplates } from '../lib/sub-account'

/** What every wallet kind allows (`get_wallet_catalog`): static domain data, asked once. */
export function useWalletCatalog(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['wallet-catalog'],
    queryFn: () => call<WalletCatalog>('get_wallet_catalog'),
    staleTime: Number.POSITIVE_INFINITY,
    enabled,
  })
}

/** The templates a new sub-account of `parent` may take; none when the wallet may hold no more (`can_add_child`). */
export function useSubAccountTemplates(parent: Ref<Store | undefined>, canAdd: Ref<boolean>) {
  const catalog = useWalletCatalog(canAdd)
  return computed(() =>
    parent.value && canAdd.value ? subAccountTemplates(catalog.data.value, parent.value.kind) : [],
  )
}

/**
 * «Создать» of «Новый субсчёт»: the sub-account under its wallet. «Отменить» deletes it — a new sub-account has no
 * operations, so the backend lets it go.
 */
export function useSubAccountCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateStoreInput) => call<Store>('create_store', { input }),
    onSuccess: (store) => {
      for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
      onCreated(store)
    },
    meta: {
      success: (data) => t('subAccount.created', { name: (data as Store).name }),
      error: 'subAccount.failed',
      undo: (data) => call<null>('delete_store', { id: (data as Store).id }),
    },
  })
}
