import { computed, type Ref } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { storeTxFilter } from '@/shared/lib/tx-filter'

import { cashBreakdown, usedCurrencies } from '../lib/cash-currencies'

/** How many of the cash wallet's operations are read to find the currencies it once held. */
const CASH_HISTORY_LIMIT = 2000

/**
 * «Наличные» by currency: what the wallet holds now, and the currencies of its past operations it holds no more
 * («Архив»). The operations are read only for a cash wallet.
 */
export function useCashBreakdown(overview: Ref<StoreOverview | undefined>) {
  const id = computed(() => overview.value?.store.id ?? '')
  const isCash = computed(() => overview.value?.store.kind === 'cash')
  const history = useQuery({
    queryKey: computed(() => ['transactions', 'cash-currencies', id.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', { filter: storeTxFilter(id.value), offset: 0, limit: CASH_HISTORY_LIMIT }),
    placeholderData: keepPreviousData,
    enabled: isCash,
  })
  return computed(() => {
    const data = overview.value
    if (!data) return { held: [], archived: [] }
    const storeIds = [data.store.id, ...data.children.map((child) => child.store.id)]
    return cashBreakdown(data.subtree_positions, usedCurrencies(history.data.value?.items ?? [], storeIds))
  })
}

/**
 * «Объединить в один кошелёк»: the pockets an older build split cash into go back into the wallet, one by one, with
 * the account merge of «Сменить вид или перенести» (`apply_store_change`, `merge_into`; the backend copies the vault
 * to `.bak` first). The operations and their history stay; only the split goes.
 */
export function useMergePockets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ walletId, pocketIds }: { walletId: string; pocketIds: string[] }) => {
      for (const pocketId of pocketIds)
        await call<StoreChangePlan>('apply_store_change', {
          input: { store_id: pocketId, change: { merge_into: { target_id: walletId } } },
        })
    },
    onSuccess: () => {
      for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
    },
    meta: { success: 'cashWallet.merged', error: 'cashWallet.mergeFailed' },
  })
}
