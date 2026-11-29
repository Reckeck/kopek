import { type Ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useStoreTree } from '@/shared/api/queries'

import { type AccountAutomation, accountAutomations } from '../lib/account-automations'
import { useMine } from './use-mine'

/**
 * «Мои автоматизации» of one account and its sub-accounts (`accountAutomations`), or all of them when `account` is
 * empty, with what the type chip (`?type=`) leaves. The account page passes its account, the automations page `?account=`.
 */
export function useAccountAutomations(account: Ref<string>) {
  const { list, items } = useMine()
  const tree = useStoreTree()
  const rows = computed<AccountAutomation[]>(() =>
    account.value
      ? accountAutomations(items.value, tree.data.value ?? [], account.value)
      : items.value.map((item) => ({ item, via: null })),
  )
  const pending = computed(() => list.isPending.value || (Boolean(account.value) && tree.isPending.value))
  return { list, rows, pending }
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
