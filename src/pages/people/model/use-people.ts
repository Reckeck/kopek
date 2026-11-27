import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useContactSummaries, useContacts } from '@/shared/api/queries'
import { useSettingsStore } from '@/shared/store/settings'

import { debtRows, debtTotals } from '../lib/people-balances'

/** The due dates and notes of every debt (`list_debt_terms`). */
export function useDebtTerms() {
  return useQuery({
    queryKey: ['debt-terms'],
    queryFn: () => call<DebtTerms[]>('list_debt_terms', { contactId: null }),
    placeholderData: keepPreviousData,
  })
}

/**
 * «Люди» (boards 847604, 848546): what everyone owes me and I owe them, the people with a debt, and the open events.
 * Sums are in the base currency (the contact summaries).
 */
export function usePeople() {
  const settings = useSettingsStore()
  const contacts = useContacts()
  const summaries = useContactSummaries()
  const terms = useDebtTerms()
  const events = useQuery({
    queryKey: ['shared-events', 'list', false],
    queryFn: () => call<SharedEventSummary[]>('list_shared_events', { filter: { include_archived: false } }),
  })

  const currency = computed(() => settings.baseCurrency)
  const rows = computed(() => debtRows(contacts.data.value ?? [], summaries.data.value ?? [], terms.data.value ?? []))
  const totals = computed(() => debtTotals(summaries.data.value ?? []))
  const openEvents = computed(() => (events.data.value ?? []).filter((event) => event.status !== 'closed'))
  const pending = computed(() => contacts.isPending.value || summaries.isPending.value)
  const error = computed(() => contacts.error.value ?? summaries.error.value)
  /** Board 400844 «Никто никому не должен»: loaded, no debt either way and no open event. */
  const empty = computed(
    () => !pending.value && !error.value && !rows.value.length && !openEvents.value.length && !events.isPending.value,
  )

  function refetch() {
    void contacts.refetch()
    void summaries.refetch()
  }

  return { currency, contacts, summaries, terms, events, rows, totals, openEvents, pending, error, empty, refetch }
}

export type PeopleData = ReturnType<typeof usePeople>
