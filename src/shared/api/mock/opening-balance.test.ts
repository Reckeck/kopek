import { describe, expect, it } from 'vitest'

import { mockBalanceOf, mockTransactions } from './demo'
import { mock } from './dispatch'

const RUB = { symbol: 'RUB', name: 'Russian Ruble', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }

const create = (name: string, kind: StoreKind, amount: string | null) =>
  mock('create_store', {
    input: {
      name,
      kind,
      color: '#64748b',
      note: '',
      liability:
        kind === 'liability'
          ? { kind: 'mortgage', rate: null, limit: null, due_day: null, monthly_payment: null }
          : null,
      opening: amount === null ? null : { asset: RUB, amount, at: '2026-10-01T00:00:00Z' },
    },
  }) as Promise<Store>

/** The opening operations of one account as `[kind, timestamp]`. */
const openingOf = (storeId: string) =>
  mockTransactions
    .flatMap((tx) => Object.entries(tx) as [string, { store_id?: string; meta: TxMeta }][])
    .filter(([, inner]) => inner.store_id === storeId && inner.meta.categories.includes('opening_balance'))
    .map(([kind, inner]) => [kind, inner.meta.timestamp])

describe('W6 a loan is created with its debt', () => {
  it('books what is owed as one service payment: the balance is negative', async () => {
    const loan = await create('Ипотека W6', 'liability', '1000000')
    expect(openingOf(loan.id)).toEqual([['payment', '2026-10-01T00:00:00Z']])
    expect(mockBalanceOf(loan.id, 'RUB')).toBe(-1_000_000)
  })

  it('keeps an opening balance of any other account a top-up', async () => {
    const bank = await create('Банк W6', 'bank', '250')
    expect(openingOf(bank.id)).toEqual([['topup', '2026-10-01T00:00:00Z']])
    expect(mockBalanceOf(bank.id, 'RUB')).toBe(250)
  })

  it('books nothing for a loan without a debt', async () => {
    const empty = await create('Кредит W6', 'liability', '0')
    const none = await create('Рассрочка W6', 'liability', null)
    expect(openingOf(empty.id)).toEqual([])
    expect(openingOf(none.id)).toEqual([])
  })
})
