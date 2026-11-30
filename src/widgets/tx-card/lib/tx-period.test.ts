import { describe, expect, it } from 'vitest'

import { periodInput, spreadFor } from './tx-period'

const YEAR: OpPeriod = { kind: 'year', start: '2026-01-01', end: '2026-12-31' }
const JANUARY: OpPeriod = { kind: 'month', start: '2026-01-01', end: '2026-01-31' }
const insurance = (spread: Spread | undefined) =>
  ({
    payment: {
      meta: {
        id: 'ins',
        timestamp: '2026-01-10T09:00:00Z',
        comment: 'ОСАГО',
        categories: ['insurance'],
        flow_id: null,
        contact_id: null,
        period: YEAR,
        spread,
      },
      store_id: 'card',
      asset: { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null },
      amount: '12000',
      fee: null,
      to: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
      price: { price_usd: '0.011', fx_override: null },
    },
  }) as unknown as Transaction

describe('tx card period edit', () => {
  it('writes the stored expense back with the new period, a one-month period without its spread', () => {
    const input = periodInput(insurance({ mode: 'even', shares: [] }), JANUARY, { mode: 'even', shares: [] })
    expect(input?.type).toBe('payment')
    expect(input?.common.period).toEqual(JANUARY)
    expect(input?.common.spread).toBeUndefined()
    expect(input?.common.timestamp).toBe('2026-01-10T09:00:00Z')
    expect(input && 'amount' in input ? input.amount : null).toBe('12000')
  })

  it('keeps a stored spread for the same period, re-derives an even one for another, drops a manual one', () => {
    const even: Spread = { mode: 'even', shares: [{ month: '2026-01', amount: '1000' }] }
    expect(spreadFor(insurance(even), YEAR)).toBe(even)
    expect(spreadFor(insurance(even), { kind: 'quarter', start: '2026-01-01', end: '2026-03-31' })).toEqual({
      mode: 'even',
      shares: [],
    })
    expect(
      spreadFor(insurance({ mode: 'manual', shares: [] }), { kind: 'quarter', start: '2026-01-01', end: '2026-03-31' }),
    ).toBeNull()
    expect(spreadFor(insurance(even), JANUARY)).toBeNull()
  })
})
