import { type Ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'

import { type AccountAutomation, accountAutomations } from '../lib/account-automations'
import { type StandingLine, accountStanding, everyStanding } from '../lib/account-standing'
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

/** Q107: what runs for an account without an automation of its own — auto interest, utility bills paid from it; every account's for ''. */
export function useAccountStanding(account: Ref<string>) {
  const tree = useStoreTree()
  const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
  return computed<StandingLine[]>(() =>
    account.value
      ? accountStanding(tree.data.value ?? [], utilities.data.value ?? [], account.value)
      : everyStanding(tree.data.value ?? [], utilities.data.value ?? []),
  )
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
