import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { frequentTransfers } from '../lib/frequent-transfers'

/** How far back «Частые переводы» look: a quarter shows the habit and stays cheap. */
const LOOKBACK_DAYS = 90

/** The wallet pairs money moved between most lately (board 532158), among the wallets on offer. */
export function useFrequentTransfers(wallets: MaybeRefOrGetter<readonly string[]>, enabled: MaybeRefOrGetter<boolean>) {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10)
  const recent = useQuery({
    queryKey: ['transactions', 'frequent-transfers', since],
    queryFn: () =>
      call<Transaction[]>('list_transactions', { filter: emptyTxFilter({ kinds: ['transfer'], from: since }) }),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    enabled,
  })
  return computed(() => frequentTransfers(recent.data.value ?? [], toValue(wallets)))
}
