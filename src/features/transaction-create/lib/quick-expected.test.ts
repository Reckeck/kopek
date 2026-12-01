import { describe, expect, it } from 'vitest'

import { emptyQuickForm } from './quick-form'
import { expectedEntries, planSaveOf, shiftDay, windowOf } from './quick-expected'

const RUB = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: null, contract: null }
const common = {
  timestamp: null,
  comment: 'note',
  categories: [],
  flow_id: null,
  contact_id: null,
  price_usd: null,
  fx_override: null,
  price: null,
  price_currency: null,
}
const transfer: TransactionInput = {
  type: 'transfer',
  common,
  from: { store: 'card' },
  to: { store: 'deposit' },
  asset: RUB,
  amount: '100000',
  fee: null,
  network: null,
  tx_hash: null,
  debt: null,
} as unknown as TransactionInput
const payment: TransactionInput = {
  type: 'payment',
  common,
  store_id: 'card',
  asset: RUB,
  amount: '12990',
  fee: null,
  to: null,
  details: {},
} as unknown as TransactionInput

describe('quick expected', () => {
  it('offers a refund for an expense, a plan and a transit for an income or a transfer', () => {
    expect(expectedEntries('payment')).toEqual(['refund'])
    expect(expectedEntries('transfer')).toEqual(['planned', 'in_transit'])
    expect(expectedEntries('convert')).toEqual([])
  })

  it('counts a window over a month end', () => {
    expect(shiftDay('2026-11-28', 10)).toBe('2026-12-08')
    expect(windowOf('in_transit', '2026-12-01', 3)).toEqual({
      state: 'in_transit',
      earliest: '2026-12-01',
      latest: '2026-12-04',
    })
  })

  it('writes a transfer in transit as an expected transfer to the target store', () => {
    const form = { ...emptyQuickForm('transfer'), expected: windowOf('in_transit', '2026-12-01', 10) }
    expect(planSaveOf(form, transfer)).toEqual({
      plan: {
        kind: 'transfer',
        from: { store: 'card' },
        to_store_id: 'deposit',
        asset: { ...RUB, quote: 'RUB' },
        amount: '100000',
        state: 'in_transit',
        reserve: false,
        earliest: '2026-12-01',
        latest: '2026-12-11',
        note: 'note',
      },
    })
  })

  it('reserves a planned own transfer; books an expense and expects its refund', () => {
    const planned = { ...emptyQuickForm('transfer'), expected: windowOf('planned', '2026-12-05', 0) }
    expect(planSaveOf(planned, transfer)?.plan.reserve).toBe(true)
    const refund = planSaveOf({ ...emptyQuickForm('payment'), expected: windowOf('refund', '2026-12-01', 30) }, payment)
    expect(refund?.book).toBe(payment)
    expect(refund?.plan).toMatchObject({ kind: 'refund', to_store_id: 'card', amount: '12990', state: 'in_transit' })
  })

  it('is an ordinary operation without a state or for a kind that has none', () => {
    expect(planSaveOf(emptyQuickForm('transfer'), transfer)).toBeNull()
    expect(
      planSaveOf({ ...emptyQuickForm('payment'), expected: windowOf('planned', '2026-12-01', 0) }, payment),
    ).toBeNull()
  })
})
