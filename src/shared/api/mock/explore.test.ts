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
