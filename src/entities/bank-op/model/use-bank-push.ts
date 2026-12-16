import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { pendingEntries } from '../lib/bank-item'

/** Query keys of the bank notifications (spec bank-push): the phone's access with the switches, and the inbox. */
export const BANK_KEYS = {
  state: ['bank-push'] as const,
  inbox: ['bank-inbox'] as const,
}

/** Whether this device reads bank notifications, its access and the banks switched on. */
export const useBankPushState = () =>
  useQuery({ queryKey: BANK_KEYS.state, queryFn: () => call<BankPushState>('bank_push_state') })

/**
 * «Из банка»: what waits for the user and the cards whose account is known. `shown` says whether the inbox has a place
 * on the screen at all: a bank is on, or something still waits.
 */
export function useBankInbox() {
  const query = useQuery({ queryKey: BANK_KEYS.inbox, queryFn: () => call<BankInboxOutput>('list_bank_inbox') })
  const state = useBankPushState()
  const pending = computed(() => pendingEntries(query.data.value?.entries ?? []))
  const cards = computed(() => query.data.value?.cards ?? [])
  const shown = computed(
    () =>
      pending.value.length > 0 ||
      Boolean(state.data.value?.banks.some((bank) => bank.on) && state.data.value.supported),
  )
  return { query, state, pending, cards, shown }
}
