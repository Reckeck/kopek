import { describe, expect, it } from 'vitest'

import { filtered, groups, totals } from './planned-groups'

const RUB: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
function view(id: string, patch: Partial<ExpectedView>): ExpectedView {
  return {
    id,
    kind: 'income',
    from: null,
    to_store_id: 'card',
    asset: RUB,
    amount: '1000',
    earliest: '2026-12-01',
    latest: '2026-12-05',
    state: 'planned',
    reserve: false,
    note: '',
    created_at: '2026-12-01T00:00:00Z',
    overdue: false,
    own_money: false,
    ...patch,
  }
}

const deposit = view('deposit', {
  kind: 'transfer',
  from: { store: 'deposit' },
  own_money: true,
  state: 'in_transit',
  amount: '250000',
})
const refund = view('refund', { kind: 'refund', state: 'in_transit', amount: '12990' })
const salary = view('salary', { amount: '5620' })
const pillow = view('pillow', {
  kind: 'transfer',
  from: { store: 'card' },
  own_money: true,
  reserve: true,
  amount: '50000',
})
const done = view('done', { state: 'arrived' })
const all = [deposit, refund, salary, pillow, done]

describe('planned groups', () => {
  it('splits in transit, planned and the recently done', () => {
    const { transit, planned, done: finished } = groups(all)
    expect(transit.map((item) => item.id)).toEqual(['deposit', 'refund'])
    expect(planned.map((item) => item.id)).toEqual(['salary', 'pillow'])
    expect(finished.map((item) => item.id)).toEqual(['done'])
  })

  it('filters by direction and by «В пути»', () => {
    expect(filtered(all, 'out').map((item) => item.id)).toEqual(['pillow'])
    expect(filtered(all, 'in').map((item) => item.id)).toEqual(['deposit', 'refund', 'salary', 'done'])
    expect(filtered(all, 'transit').map((item) => item.id)).toEqual(['deposit', 'refund'])
  })

  it('sums what is awaited and what leaves, the reserve among it', () => {
    const sums = totals(all)
    expect(sums.coming).toEqual({ amount: 250000 + 12990 + 5620, currency: 'RUB' })
    expect(sums.ownOnTheWay).toEqual({ amount: 250000, currency: 'RUB' })
    expect(sums.leaving).toEqual({ amount: 50000, currency: 'RUB' })
    expect(sums.reserved).toEqual({ amount: 50000, currency: 'RUB' })
  })
})
