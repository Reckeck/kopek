import { describe, expect, it } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'
import { emptyTxFilter, storeTxFilter } from '@/shared/lib/tx-filter'

import { type ExploreMockContext, mockListTxs } from './explore'

function payment(id: string, store: string, symbol: string): Transaction {
  return {
    payment: {
      meta: { id, timestamp: '2026-11-10T09:00:00Z', categories: [], comment: '', origin: 'manual' },
      store_id: store,
      asset: fiatRef(symbol),
      amount: '5',
      fee: null,
      to: null,
      details: {},
      price: { price_usd: null },
    },
  } as unknown as Transaction
}

const context: ExploreMockContext = {
  transactions: [
    payment('cash-usd', 'cash', 'USD'),
    payment('cash-rub', 'cash', 'RUB'),
    payment('card-usd', 'card', 'USD'),
  ],
  tree: [],
  contacts: [],
  scope: (storeId) => [storeId],
}

const idsOf = (filter: TxFilter) =>
  mockListTxs(filter, context)
    .map((tx) => (tx as unknown as { payment: { meta: { id: string } } }).payment.meta.id)
    .sort()

// The same cases as `an_asset_*` in crates/money/src/ledger_tests.rs.
describe('mock operations filter: asset', () => {
  it('keeps operations with a leg in the currency, any case', () => {
    expect(idsOf(emptyTxFilter({ asset: 'usd' }))).toEqual(['card-usd', 'cash-usd'])
  })

  it('with a wallet means that wallet’s currency', () => {
    expect(idsOf({ ...storeTxFilter('cash'), asset: 'USD' })).toEqual(['cash-usd'])
  })

  it('an empty asset is no filter', () => {
    expect(idsOf(emptyTxFilter({ asset: '' }))).toHaveLength(3)
  })
})

// The same rule as `intersects_period` in crates/money/src/ledger.rs: the period, or the month of the date.
describe('mock operations filter: «За период»', () => {
  const october = { kind: 'month', start: '2026-10-01', end: '2026-10-31' } as OpPeriod
  const forOctober = payment('for-october', 'cash', 'USD')
  ;(forOctober as unknown as { payment: { meta: { period: OpPeriod } } }).payment.meta.period = october
  const ctx = { ...context, transactions: [forOctober, payment('plain', 'cash', 'USD')] }
  const ids = (filter: TxFilter) =>
    mockListTxs(filter, ctx)
      .map((tx) => (tx as unknown as { payment: { meta: { id: string } } }).payment.meta.id)
      .sort()

  it('finds an operation by the period it is for, one without a period by the month of its date', () => {
    expect(ids(emptyTxFilter({ period: { from: '2026-10-01', to: '2026-10-31' } }))).toEqual(['for-october'])
    expect(ids(emptyTxFilter({ period: { from: '2026-11-01', to: '2026-11-30' } }))).toEqual(['plain'])
  })

  it('combines with the money dates by AND', () => {
    const both = emptyTxFilter({
      from: '2026-11-01',
      to: '2026-11-30',
      period: { from: '2026-10-01', to: '2026-10-31' },
    })
    expect(ids(both)).toEqual(['for-october'])
  })
})
