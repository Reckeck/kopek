import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { quickDefaultIds, quickWalletNodes } from '@/features/transaction-create'
import { useStoreTree } from '@/shared/api/queries'
import { type QuickAddRequest, quickAddRequest } from '@/shared/lib/quick-add'

import { walletHere } from '../lib/quick-add-start'

/** The wallets quick add writes on, and the request it opens with: on an account's page, that account. */
export function useQuickWallets() {
  const tree = useStoreTree()
  const walletIds = computed(() => quickWalletNodes(tree.data.value).map((node) => node.store.id))
  const defaultIds = computed(() => quickDefaultIds(tree.data.value))
  const route = useRoute()
  /** On an account's page a new operation starts on that account (or its sub-account), not the remembered one. */
  function requestHere(): QuickAddRequest | null {
    const request = quickAddRequest.value
    if (request?.storeId || request?.edit || request?.fromContactId || route.name !== 'wallet') return request
    const here = walletHere(String(route.params.id ?? ''), tree.data.value ?? [], walletIds.value)
    return here ? { ...request, storeId: here } : request
  }
  return { tree, walletIds, defaultIds, requestHere }
}
