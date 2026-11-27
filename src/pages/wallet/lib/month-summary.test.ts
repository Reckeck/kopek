import { describe, expect, it, vi } from 'vitest'

import { monthSummary } from './month-summary'

interface FakeTx {
  move: boolean
  legs: { store_id: string; amount: string; to_store_id: string | null; price_usd: string | null }[]
}
vi.mock('@/shared/lib/transactions', () => ({
  txIsMove: (tx: FakeTx) => tx.move,
  txPrincipalLegs: (tx: FakeTx) => tx.legs,
}))

const row: StoreMonthRow = { month: '2026-11', inflow: '150000', outflow: '-98000', tx_count: 3 }
const ids = new Set(['card', 'card-sub'])
const tx = (move: boolean, amount: string, to: string | null = null) =>
  ({ move, legs: [{ store_id: 'card', amount, to_store_id: to, price_usd: null }] }) as unknown as Transaction

describe('monthSummary', () => {
  it('splits the outflow into spending and moves to other own accounts', () => {
    const summary = monthSummary(row, [tx(true, '-60000', 'cash'), tx(false, '-38000')], ids, 1, [])
    expect(summary).toMatchObject({ month: '2026-11', inflow: 150000, spent: 38000, moved: 60000 })
  })

  it('leaves out moves inside the account and its sub-accounts', () => {
    expect(monthSummary(row, [tx(true, '-5000', 'card-sub')], ids, 1, [])?.moved).toBe(0)
  })

  it('finds the lowest day of the month', () => {
    const days = [
      { date: '2026-10-31', value: 1 },
      { date: '2026-11-04', value: 16620 },
      { date: '2026-11-10', value: 50000 },
    ]
    expect(monthSummary(row, [], ids, 1, days)?.lowest).toEqual({ date: '2026-11-04', value: 16620 })
  })

  it('is empty without a month row', () => {
    expect(monthSummary(undefined, [], ids, 1, [])).toBeNull()
  })
})
