import { type Ref, computed, onScopeDispose, watchEffect } from 'vue'

import { bulkNet } from '@/features/transaction-bulk'
import { type ListEntry, groupEntriesByDay } from '@/entities/transaction'
import { bottomSlotTaken } from '@/shared/lib/bottom-slot'
import { useIsPhone } from '@/shared/lib/phone'
import { useSelection } from '@/shared/lib/selection'
import { txId } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'

import { opsSwitchHidden } from '../ui/transactions-section'

/**
 * Picking operations in the list (boards 372546, 373452): the selection, the sum of the pick in the
 * base currency, and the place its bar takes — the phone's bottom bar, the computer's toolbar row
 * (which a result's chips take too). A card purchase can be in the pick (a day's «выбрать весь день», a hold); its sum
 * counts, the actions skip it (purchases-journal J2).
 */
export function useOpsPick(rows: Ref<ListEntry[]>, fxPerUsd: () => string | undefined, result: () => boolean) {
  const selection = useSelection(() => rows.value.map((entry) => entry.id))
  const context = useTxContext()
  const phone = useIsPhone()

  const net = computed(() => {
    const rate = fxPerUsd()
    if (!rate || !selection.active.value) return null
    const picked = rows.value.filter((entry) => selection.has(entry.id))
    return bulkNet(groupEntriesByDay(picked, Number(rate), context.rootOf))
  })

  watchEffect(() => {
    opsSwitchHidden.value = selection.active.value || result()
    bottomSlotTaken.value = selection.active.value && phone.value
  })
  onScopeDispose(() => {
    opsSwitchHidden.value = false
    bottomSlotTaken.value = false
  })

  return { selection, net, pick: (tx: Transaction) => selection.toggle(txId(tx)) }
}
