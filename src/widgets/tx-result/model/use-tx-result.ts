import { type Ref, computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { txNetBase } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { accountContactId, txMeta, txRouteSides } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'

import { type ResultEntry, resultStats } from '../lib/result-stats'

/** Local `YYYY-MM-DD` of an RFC3339 moment. */
function localDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** The months the filter's period spans, the current month at most; `null` for «all time». */
function periodMonths(filter: TxFilter, now: Date): { from: string; to: string } | null {
  if (!filter.from && !filter.to) return null
  const current = localDay(now.toISOString()).slice(0, 7)
  const from = (filter.from ?? filter.to ?? '').slice(0, 7)
  const to = (filter.to ?? current).slice(0, 7)
  return { from, to: to > current && from <= current ? current : to }
}

/**
 * Every operation a result keeps, not only the loaded page (boards 437954, 409005, 409535): its net in the
 * base currency for the head's «всего», and the figures of the chart and the «Выборка» panel. Asked only
 * while the list is a result.
 */
export function useTxResult(filter: Ref<TxFilter>, active: () => boolean, fxPerUsd: () => string | undefined) {
  const context = useTxContext()
  const all = useQuery({
    queryKey: computed(() => ['transactions', 'result', filter.value]),
    queryFn: () => call<Transaction[]>('list_transactions', { filter: filter.value }),
    enabled: computed(active),
    placeholderData: keepPreviousData,
  })
  const where = (tx: Transaction) => {
    const contact = txMeta(tx).contact_id
    if (contact) return context.contactName(contact)
    const { from, to } = txRouteSides(tx)
    const far = [to, from].find((side) => side && !('store' in side))
    if (far) return accountContactId(far) ? context.contactName(accountContactId(far) ?? '') : context.sideLabel(far)
    return context.sideLabel(from ?? to)
  }
  const stats = computed(() => {
    const rate = fxPerUsd()
    if (!rate || !all.data.value) return null
    const entries: ResultEntry[] = all.data.value.map((tx) => ({
      date: localDay(txMeta(tx).timestamp),
      value: txNetBase(tx, Number(rate), context.rootOf),
      where: where(tx),
    }))
    return resultStats(entries, periodMonths(filter.value, new Date()))
  })
  return { stats, sum: computed(() => stats.value?.sum ?? null), pending: computed(() => all.isPending.value) }
}
