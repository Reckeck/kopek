import { type Ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'

import { type ManagerView, managerView } from '../lib/manager-view'
import { useHandSchemes } from './use-hand-schemes'
import { useMine } from './use-mine'

/**
 * The automations manager's list (Q128): «Мои автоматизации» of one account and its sub-accounts with what the app does
 * for it (`managerView`), or all of them when `account` is empty, by group. The account page passes its account, the
 * automations page its «Счёт» chip. `pending` until the list, the tree and the schemes are read (no row jumps groups).
 */
export function useAutomationsManager(account: Ref<string>) {
  const { list, items } = useMine()
  const tree = useStoreTree()
  const hand = useHandSchemes()
  const utilities = useQuery({
    queryKey: ['utilities'],
    queryFn: () => call<UtilityItem[]>('list_utility_items'),
    placeholderData: keepPreviousData,
  })
  const view = computed<ManagerView>(() =>
    managerView({
      items: items.value,
      roots: tree.data.value ?? [],
      utilities: utilities.data.value ?? [],
      account: account.value,
      handSchemes: hand.value ?? new Set(),
    }),
  )
  const pending = computed(
    () => list.isPending.value || hand.value === null || (Boolean(account.value) && tree.isPending.value),
  )
  return { list, view, hand, pending }
}

/** The automations page's «Счёт» filter: `?account=<id>` in the address, so «Назад» brings it back; '' for every account. */
export function useAccountFilter() {
  const route = useRoute()
  const router = useRouter()
  return computed<string>({
    get: () => (typeof route.query.account === 'string' ? route.query.account : ''),
    set: (id) => void router.replace({ query: { ...route.query, account: id || undefined } }),
  })
}
