import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useContactBalances, useContactSummaries, useContacts } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { useSettingsStore } from '@/shared/store/settings'

import { debtMarkers, debtMonth } from '../lib/debt-chart'
import { debtMoves, debtStats } from '../lib/debt-moves'
import { debtParts } from '../lib/people-balances'

/** Debt operations read for the chart and «За всё время»: a person's whole history fits. */
const DEBT_LIMIT = 500
/** «История с Олегом»: the last few operations. */
const HISTORY_LIMIT = 3

/**
 * One person's debt (boards 858478, 1013767, and the panel of 848546): what is owed now and of what it is made, the
 * month's step chart, the totals of all time and the last operations with them.
 */
export function useContactDebt(contactId: MaybeRefOrGetter<string>) {
  const settings = useSettingsStore()
  const id = computed(() => toValue(contactId))
  const enabled = computed(() => !!id.value)
  const contacts = useContacts()
  const summaries = useContactSummaries()
  const balances = useContactBalances()
  const currency = computed(() => settings.baseCurrency)

  const debts = useQuery({
    queryKey: computed(() => ['transactions', 'contact-debts', id.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: emptyTxFilter({ contact_id: id.value, debt_only: true }),
        offset: 0,
        limit: DEBT_LIMIT,
      }),
    placeholderData: keepPreviousData,
    enabled,
  })
  const history = useQuery({
    queryKey: computed(() => ['transactions', 'contact-history', id.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: emptyTxFilter({ contact_id: id.value }),
        offset: 0,
        limit: HISTORY_LIMIT,
      }),
    placeholderData: keepPreviousData,
    enabled,
  })
  const events = useQuery({
    queryKey: computed(() => ['shared-events', 'contact', id.value]),
    queryFn: () => call<ContactEventBalance[]>('get_contact_shared_events', { contactId: id.value }),
    placeholderData: keepPreviousData,
    enabled,
  })

  const contact = computed(() => (contacts.data.value ?? []).find((entry) => entry.id === id.value) ?? null)
  const summary = computed(() => (summaries.data.value ?? []).find((entry) => entry.contact_id === id.value) ?? null)
  const net = computed(() => Number(summary.value?.receivable_base ?? 0) - Number(summary.value?.payable_base ?? 0))
  const parts = computed(() => debtParts(net.value, events.data.value ?? [], currency.value))
  const moves = computed(() => debtMoves(debts.data.value?.items ?? [], currency.value))
  const today = localDate(new Date())
  const days = computed(() => debtMonth(moves.value, net.value, today))
  const markers = computed(() => debtMarkers(days.value))
  const stats = computed(() => debtStats(moves.value))
  /** The debt in its own asset when it is in one: «Записать возврат» starts on that sum. */
  const single = computed(() => {
    const own = (balances.data.value ?? []).filter(
      (row) => row.contact_id === id.value && Number(row.receivable) - Number(row.payable) !== 0,
    )
    const [only, ...rest] = own
    return only && !rest.length ? { asset: only.asset, amount: Number(only.receivable) - Number(only.payable) } : null
  })

  /** «Записать возврат»: a transfer as a debt, from the person when they owe me, to them when I owe. */
  function recordReturn() {
    const owed = single.value?.amount ?? net.value
    const amount = single.value ? String(Math.abs(single.value.amount)) : undefined
    const side = owed < 0 ? { toContactId: id.value } : { fromContactId: id.value }
    openQuickAdd({ kind: 'transfer', asDebt: true, amount, asset: single.value?.asset, ...side })
  }

  const pending = computed(() => contacts.isPending.value || summaries.isPending.value)
  return {
    id,
    contact,
    currency,
    net,
    parts,
    days,
    markers,
    stats,
    moves,
    debts,
    history,
    events,
    pending,
    recordReturn,
  }
}

export type ContactDebt = ReturnType<typeof useContactDebt>
