import { describe, expect, it } from 'vitest'

import { matchingOperations } from './match-operations'

const RUB = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const item = {
  id: 'expected',
  kind: 'income',
  from: null,
  to_store_id: 'card',
  asset: RUB,
  amount: '100000',
  earliest: '2026-12-01',
  latest: '2026-12-05',
  state: 'in_transit',
  reserve: false,
  note: '',
  created_at: '2026-12-01T00:00:00Z',
  overdue: false,
  own_money: false,
} as ExpectedView
const topup = (id: string, store: string, amount: string, day: string, symbol = 'RUB') =>
  ({
    topup: { meta: { id, timestamp: `${day}T10:00:00Z` }, store_id: store, asset: { ...RUB, symbol }, amount },
  }) as unknown as Transaction

describe('matchingOperations', () => {
  it('finds an arrival within 2 % and the window ± 3 days, the closest sum first', () => {
    const found = matchingOperations(item, [
      topup('far', 'card', '101900', '2026-12-08'),
      topup('near', 'card', '99500', '2026-12-03'),
      topup('late', 'card', '100000', '2026-12-10'),
      topup('over', 'card', '103000', '2026-12-03'),
      topup('other', 'deposit', '100000', '2026-12-03'),
      topup('usd', 'card', '100000', '2026-12-03', 'USD'),
    ])
    expect(found.map((tx) => (tx as unknown as { topup: { meta: { id: string } } }).topup.meta.id)).toEqual([
      'near',
      'far',
    ])
  })
})
