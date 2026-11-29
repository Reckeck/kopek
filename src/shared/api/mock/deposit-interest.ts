/**
 * Q110 in the mock, as `money::interest_payout` and `usecases::money::interest::check_interest`: the payout day of a
 * deposit's interest, the booking that waits for «верно?», the answer and the todo it leaves on Home.
 */
import { txId } from '@/shared/lib/transactions'

import { resolve } from './core'
import type { MockCommands } from './core'
import { mockStores, mockTransactions, priceOf } from './demo'
import { mockTransactionFrom } from './ledger/transaction-from'

const invalid = (message: string) => Promise.reject({ code: 'INVALID_INPUT', message })
const iso = (date: Date) => date.toISOString().slice(0, 10)

/** The core's `last_payout`: the latest payout day on or before `today`, clamped to the month's last day. */
export function mockLastPayout(terms: DepositTerms, today: Date): string {
  const wanted = (() => {
    const day = terms.interest_day
    if (!day) return 1
    if (day === 'last_day') return 31
    if (day === 'opening') return terms.opened_at ? Number(terms.opened_at.slice(8, 10)) : 1
    return day.day
  })()
  const inMonth = (year: number, month: number) =>
    new Date(Date.UTC(year, month, Math.min(wanted, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())))
  const now = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  const here = inMonth(now.getUTCFullYear(), now.getUTCMonth())
  return iso(here <= now ? here : inMonth(now.getUTCFullYear(), now.getUTCMonth() - 1))
}

/** The `Topup`'s main body, the only kind a booking of interest is. */
const topupOf = (tx: Transaction | undefined) => (tx && 'topup' in tx ? tx.topup : null)

/**
 * What the scheduler does on the payout day (`post_due_interest`), for e2e and the demo: books `amount` on the account
 * as `deposit_interest` and leaves the question. Returns the operation's id.
 */
export function mockPostInterest(storeId: string, amount: string, today = new Date()): string {
  const store = mockStores.find((entry) => entry.id === storeId)
  if (!store?.deposit) throw new Error(`no terms on ${storeId}`)
  const day = mockLastPayout(store.deposit, today)
  const binding = store.binding
  const asset = typeof binding === 'object' && binding && 'asset' in binding ? binding.asset : null
  const symbol = asset?.symbol ?? 'RUB'
  const tx = mockTransactionFrom(
    {
      type: 'topup',
      common: {
        timestamp: `${day}T09:00:00Z`,
        comment: `% ${day.slice(0, 7)}`,
        categories: ['deposit_interest'],
        flow_id: null,
        contact_id: null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: storeId,
      asset: { symbol, name: symbol, coingecko_id: null, chain: 'fiat', contract: null },
      amount,
      fee: null,
      from: null,
      details: {},
    } as TransactionInput,
    priceOf,
  )
  mockTransactions.push(tx)
  store.deposit = { ...store.deposit, interest_check: { tx_id: txId(tx), booked: amount, confirmed: false } }
  return txId(tx)
}

/** `DepositReport.last_interest`. */
export function mockLastInterest(store: Store): LastInterest | null {
  const check = store.deposit?.interest_check
  const topup = topupOf(mockTransactions.find((tx) => txId(tx) === check?.tx_id))
  if (!check || !topup) return null
  return { timestamp: topup.meta.timestamp, amount: topup.amount, booked: check.booked, confirmed: check.confirmed }
}

/** The todos `interest_check` of `all_today_todos`. */
export function mockInterestTodos(stores: Store[]): TodayTodo[] {
  return stores.flatMap((store) => {
    const last = store.archived ? null : mockLastInterest(store)
    if (!last || last.confirmed) return []
    const date = last.timestamp.slice(0, 10)
    return [
      {
        kind: 'interest_check',
        date,
        title: store.name,
        source_id: store.id,
        source_kind: 'store',
        amount: last.amount,
      },
    ]
  })
}

export const interestCheckCommands: MockCommands = {
  check_interest: ({ body }) => {
    const input = body as CheckInterestInput
    if (!(Number(input.amount) > 0)) return invalid('the amount must be above zero')
    const store = mockStores.find((entry) => entry.id === input.store_id)
    if (!store) return Promise.reject({ code: 'MISSING', message: `store ${input.store_id}` })
    const check = store.deposit?.interest_check
    if (!store.deposit || !check) return invalid('no interest waits for a check')
    const topup = topupOf(mockTransactions.find((tx) => txId(tx) === check.tx_id))
    if (!topup) return Promise.reject({ code: 'MISSING', message: 'transaction' })
    topup.amount = input.amount
    store.deposit = { ...store.deposit, interest_check: { ...check, confirmed: input.confirmed } }
    return resolve(store)
  },
}
