import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { localDate } from '@/shared/lib/planning'
import { txContactIds } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { debtMoves } from '../lib/debt-moves'
import { type PersonMove, debtAgeDays, debtFacts, debtHistory, lastMonths } from '../lib/debts-history'
import { usePeople } from './use-people'

/** Debt operations read for the months: years of them fit. */
const DEBT_LIMIT = 1000
/** «Долги по месяцам»: half a year (board 858694, «июн … ноя»). */
const MONTHS = 6

/**
 * «Долги» (boards 858694, 1013997): the two totals, both sides month by month with the balance, and who has owed
 * longest. Everyone's debt now is walked back through the debt operations.
 */
export function usePeopleDebts() {
  const people = usePeople()
  const debts = useQuery({
    queryKey: ['transactions', 'debts-all'],
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: emptyTxFilter({ debt_only: true }),
        offset: 0,
        limit: DEBT_LIMIT,
      }),
    placeholderData: keepPreviousData,
  })
  const today = localDate(new Date())
  const moves = computed<PersonMove[]>(() =>
    (debts.data.value?.items ?? []).flatMap((tx) => {
      const contactId = txContactIds(tx)[0]
      return contactId ? debtMoves([tx], people.currency.value).map((move) => ({ ...move, contactId })) : []
    }),
  )
  const nets = computed(() => new Map(people.rows.value.map((row) => [row.id, row.net])))
  const months = computed(() => debtHistory(nets.value, moves.value, lastMonths(today, MONTHS)))
  /** «Балансы»: each person's debt operations and the day the debt took its side. */
  const facts = computed(() => debtFacts(nets.value, moves.value))
  /** «Кто дольше всех»: the open debts, the oldest first; one an operation does not date goes last. */
  const longest = computed(() => {
    const now = Date.now()
    return people.rows.value
      .filter((row) => row.net !== 0)
      .map((row) => ({
        row,
        days: debtAgeDays(
          row.net,
          moves.value.filter((move) => move.contactId === row.id),
          now,
        ),
      }))
      .sort((left, right) => (right.days ?? -1) - (left.days ?? -1))
  })
  return { people, debts, months, facts, longest }
}

export type PeopleDebtsData = ReturnType<typeof usePeopleDebts>
