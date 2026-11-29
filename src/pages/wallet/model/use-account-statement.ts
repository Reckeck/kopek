import { computed, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { storeTxFilter } from '@/shared/lib/tx-filter'

import { STATEMENT_KINDS, type StatementKind } from '../lib/statement'
import { localDay } from './use-account-history'

/** Most operations of one month the statement lists (the core's page limit). */
const MONTH_TX_LIMIT = 500

/** The last day of a `YYYY-MM` month. */
function monthEnd(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return localDay(new Date(year, number, 0))
}

/**
 * «Account — statement» (board 442759): the chosen month (`?month=`, the current one by default) and what kind of
 * operations it keeps (`?kind=`), both in the URL; the month's operations of the account, its sub-accounts included.
 */
export function useAccountStatement(id: Ref<string>, months: Ref<readonly StoreMonthRow[]>) {
  const route = useRoute()
  const router = useRouter()
  const current = localDay(new Date()).slice(0, 7)

  const month = computed<string>({
    get: () => {
      const value = String(route.query.month ?? '')
      return months.value.some((row) => row.month === value) ? value : current
    },
    set: (value) => void router.replace({ query: { ...route.query, month: value === current ? undefined : value } }),
  })
  const kind = computed<StatementKind>({
    get: () => {
      const value = String(route.query.kind ?? '')
      return (STATEMENT_KINDS as readonly string[]).includes(value) ? (value as StatementKind) : 'all'
    },
    set: (value) => void router.replace({ query: { ...route.query, kind: value === 'all' ? undefined : value } }),
  })
  const filter = computed<TxFilter>(() => ({
    ...storeTxFilter(id.value),
    from: `${month.value}-01`,
    to: monthEnd(month.value),
  }))
  const txs = useQuery({
    queryKey: computed(() => ['transactions', 'account-statement', id.value, month.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: MONTH_TX_LIMIT }),
    placeholderData: keepPreviousData,
  })
  return { month, kind, filter, txs }
}
