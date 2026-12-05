import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

import { subAccountTemplates } from '../lib/sub-account'
import { invalidateVaultData } from '@/shared/lib/vault-data'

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
 * «Создать» of «Новый субсчёт»: the sub-account under its wallet, with its interest terms when given. «Отменить» deletes it — a new sub-account has no
 * operations, so the backend lets it go.
 */
export function useSubAccountCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    // Q69: a savings account, deposit or ПДС gets its «Условия» right after it is made.
    mutationFn: async ({ input, terms }: { input: CreateStoreInput; terms: DepositTerms | null }) => {
      const store = await call<Store>('create_store', { input })
      return terms ? call<Store>('set_deposit_terms', { input: { store_id: store.id, terms } }) : store
    },
    onSuccess: (store) => {
      void invalidateVaultData(queryClient)
      onCreated(store)
    },
    meta: {
      success: (data) => t('subAccount.created', { name: (data as Store).name }),
      error: 'subAccount.failed',
      undo: (data) => call<null>('delete_store', { id: (data as Store).id }),
    },
  })
}
