import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

/** The three ways of board «Сменить вид или перенести» (1025591 / 389743). */
export type ChangeWay = 'kind' | 'move' | 'merge'

/** The backend change of a picked way and target; `null` until the target is picked. */
export function storeChange(way: ChangeWay | null, target: string): StoreChange | null {
  if (!way || !target) return null
  if (way === 'kind') return { change_kind: { kind: target as StoreKind } }
  if (way === 'move') return { move_to: { parent_id: target } }
  return { merge_into: { target_id: target } }
}

/** What the change would do (`plan_store_change`, writes nothing): asked again whenever the pick changes. */
export function useStoreChangePlan(storeId: Ref<string>, change: Ref<StoreChange | null>) {
  return useQuery({
    // no placeholder: a plan of another pick would show its conflicts for this one
    queryKey: computed(() => ['store-change-plan', storeId.value, change.value]),
    queryFn: () =>
      call<StoreChangePlan>('plan_store_change', { input: { store_id: storeId.value, change: change.value } }),
    enabled: computed(() => change.value !== null),
  })
}

/** Where the account may go as a sub-account (`store_move_targets`). */
export function useMoveTargets(storeId: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    // no placeholder: another account's targets are not this one's
    queryKey: computed(() => ['store-move-targets', storeId.value]),
    queryFn: () => call<StoreMoveTargets>('store_move_targets', { id: storeId.value }),
    enabled,
  })
}

/** Puts the vault back as it was before the change (`undo_store_change`, by the token the change returned). */
export function undoStoreChange(data: unknown) {
  const token = (data as StoreChangePlan).undo_token
  if (!token) return
  const input: UndoStoreChangeInput = { token }
  return call<null>('undo_store_change', { input })
}

/**
 * Makes the change (`apply_store_change`; the backend copies the vault to `.bak` first). The toast's
 * «Отменить» puts everything back while nothing changed since (Q104).
 */
export function useStoreChangeApply() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StoreChangeInput) => call<StoreChangePlan>('apply_store_change', { input }),
    onSuccess: () => {
      for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
    },
    meta: { success: 'accountSettings.change.done', error: 'accountSettings.change.failed', undo: undoStoreChange },
  })
}
