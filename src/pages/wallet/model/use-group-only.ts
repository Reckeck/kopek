import { type Ref, ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call, parseError } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { holdsOwnMoney } from '@/shared/lib/store-group'

/**
 * Q61: «Выключить основной счёт» — the parent's own balance off, so it is only a group of its sub-accounts — and back on.
 * Off is refused while money lies on the account itself (the core's `OWN_BALANCE_NOT_EMPTY`): then `blocked` opens the
 * hint whose «Перевести» (`moveOut`) starts a transfer from the account to a sub-account. «Отменить» puts it back.
 */
export function useGroupOnly(overview: Ref<StoreOverview | undefined>) {
  const queryClient = useQueryClient()
  const blocked = ref(false)
  const mutation = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => call<Store>('set_store_group_only', { id, groupOnly: on }),
    onSuccess: () => {
      for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
    },
    onError: (err) => {
      if (parseError(err).code === 'OWN_BALANCE_NOT_EMPTY') blocked.value = true
    },
    meta: {
      success: (_data: unknown, input: unknown) =>
        (input as { on: boolean }).on ? 'groupOnly.offDone' : 'groupOnly.onDone',
      error: 'groupOnly.failed',
      undo: (_data, input) => {
        const { id, on } = input as { id: string; on: boolean }
        return call<Store>('set_store_group_only', { id, groupOnly: !on })
      },
    },
  })

  /** `on` = only a group (own balance off). Asked with money on the account, it shows the hint instead. */
  function set(on: boolean) {
    const data = overview.value
    if (!data) return
    if (on && holdsOwnMoney(data)) {
      blocked.value = true
      return
    }
    mutation.mutate({ id: data.store.id, on })
  }

  function moveOut() {
    const data = overview.value
    blocked.value = false
    if (data)
      openQuickAdd({ kind: 'transfer', storeId: data.store.id, toStoreId: data.children[0]?.store.id, ownMoney: true })
  }

  return { set, blocked, moveOut, pending: mutation.isPending }
}
