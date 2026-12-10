import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useTxTitle } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { dateFormat } from '@/shared/lib/format'
import { txId, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'

/** What still holds the account: the records the delete dialog lists. Read again on every open. */
export function useStoreLinks(id: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean>) {
  return useQuery({
    queryKey: computed(() => ['store-links', toValue(id)]),
    queryFn: () => call<StoreLink[]>('get_store_links', { id: toValue(id) }),
    enabled: () => toValue(enabled),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
}

export interface OperationLine {
  title: string
  /** «10 декабря»; the year too when it is not this one. */
  day: string
  amount: string | null
  currency: string
}

function dayOf(stamp: string): string {
  const date = new Date(stamp)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return dateFormat({ day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }).format(date)
}

/**
 * The titles of the operations in the list, by the row title helper of the operations list. The operations are read
 * only when the list has one; a tied operation need not touch the account, so the whole ledger is the source.
 */
export function useOperationTitles(links: MaybeRefOrGetter<readonly StoreLink[]>, enabled: MaybeRefOrGetter<boolean>) {
  const wanted = computed(() => toValue(links).some((link) => link.kind === 'operation'))
  const ledger = useQuery({
    queryKey: ['store-links', 'operations'],
    queryFn: () => call<Transaction[]>('list_transactions', { filter: emptyTxFilter() }),
    enabled: () => toValue(enabled) && wanted.value,
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
  const titleOf = useTxTitle()
  return computed(() => {
    const titles = new Map<string, OperationLine>()
    for (const tx of ledger.data.value ?? []) {
      const leg = txPrincipalLegs(tx)[0]
      titles.set(txId(tx), {
        title: titleOf(tx).text,
        day: dayOf(txMeta(tx).timestamp),
        amount: leg?.amount ?? null,
        currency: leg?.asset.symbol ?? '',
      })
    }
    return titles
  })
}
