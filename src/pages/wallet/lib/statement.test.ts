import { describe, expect, it, vi } from 'vitest'

import { accountFlow, monthsNet, statementDays } from './statement'

interface FakeTx {
  at: string
  legs: { store_id: string; amount: string; price_usd: string | null }[]
}
vi.mock('@/shared/lib/transactions', () => ({
  txMeta: (tx: FakeTx) => ({ timestamp: tx.at }),
  txPrincipalLegs: (tx: FakeTx) => tx.legs,
}))

const ids = new Set(['card', 'sub'])
const tx = (at: string, ...legs: [string, string][]) =>
  ({ at, legs: legs.map(([store_id, amount]) => ({ store_id, amount, price_usd: null })) }) as unknown as Transaction

describe('accountFlow', () => {
  it('sums the legs on the account and nets a move inside it', () => {
    expect(accountFlow(tx('2026-11-18T10:00', ['card', '-100'], ['cash', '100']), ids, 1)).toBe(-100)
    expect(accountFlow(tx('2026-11-18T10:00', ['card', '-100'], ['sub', '100']), ids, 1)).toBe(0)
  })
})

describe('statementDays', () => {
  const txs = [
    tx('2026-11-17T09:00', ['card', '-890']),
    tx('2026-11-18T10:00', ['card', '-3420']),
    tx('2026-11-18T12:00', ['card', '15000']),
  ]
  it('groups by day, newest first, with the day total', () => {
    const days = statementDays(txs, ids, 1, 'all')
    expect(days.map((day) => [day.date, day.total, day.txs.length])).toEqual([
      ['2026-11-18', 11580, 2],
      ['2026-11-17', -890, 1],
    ])
  })
  it('keeps only what came in or went out', () => {
    expect(statementDays(txs, ids, 1, 'in').map((day) => day.total)).toEqual([15000])
    expect(statementDays(txs, ids, 1, 'out').map((day) => day.total)).toEqual([-3420, -890])
  })
})

describe('monthsNet', () => {
  it('adds inflow less outflow', () => {
    const row = (inflow: string, outflow: string) => ({ month: '2026-11', inflow, outflow, tx_count: 1 })
    expect(monthsNet([row('150000', '98000'), row('100', '-200')])).toBe(51900)
  })
})
