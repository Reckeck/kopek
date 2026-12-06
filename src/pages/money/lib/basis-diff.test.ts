import { describe, expect, it } from 'vitest'

import { basisDiff } from './basis-diff'

const row = (key: string, actual: number, ids: string[]) =>
  ({ key, actual: String(actual), tx_ids: ids }) as unknown as FlowRow
const op = (id: string, here: number, other: number): MovedOperation => ({
  tx_id: id,
  money_month: '2026-12',
  months: ['2027-01'],
  here: String(here),
  other: String(other),
})
const flow = (income: FlowRow[], flexible: FlowRow[], moved: MovedOperation[] = []) =>
  ({
    moved,
    groups: [
      { kind: 'income', actual: String(income.reduce((sum, entry) => sum + Number(entry.actual), 0)), rows: income },
      {
        kind: 'flexible',
        actual: String(flexible.reduce((sum, entry) => sum + Number(entry.actual), 0)),
        rows: flexible,
      },
    ],
  }) as unknown as MonthFlow

describe('basis diff', () => {
  it('finds nothing when both readings agree', () => {
    const month = flow([row('operation:a', 100, ['a'])], [row('category:food', 40, ['b'])])
    expect(basisDiff(month, month)).toEqual({ same: true, income: 0, spent: 0, moved: [], rows: {} })
  })

  it('names the sums and the operations that belong to another month', () => {
    const byMoney = flow(
      [row('operation:a', 100, ['a']), row('operation:bonus', 50, ['bonus'])],
      [row('category:food', 40, ['b', 'ahead'])],
      [op('ahead', 15, 0), op('bonus', 50, 0)],
    )
    const byPeriod = flow([row('operation:a', 100, ['a'])], [row('category:food', 25, ['b'])])
    const diff = basisDiff(byMoney, byPeriod)
    expect(diff.same).toBe(false)
    expect(diff.income).toBe(50)
    expect(diff.spent).toBe(15)
    expect(diff.moved.map((entry) => entry.tx_id)).toEqual(['ahead', 'bonus'])
    expect(diff.rows).toEqual({ 'operation:bonus': 0, 'category:food': 25 })
    expect(basisDiff(byPeriod, byMoney)).toMatchObject({ income: -50, spent: -15, rows: { 'category:food': 40 } })
  })

  it('counts an operation spread over months though both readings have it in the month', () => {
    const diff = basisDiff(
      flow([], [row('category:insurance', 300, ['policy'])], [op('policy', 300, 900)]),
      flow([], [row('category:insurance', 900, ['policy'])], [op('policy', 900, 300)]),
    )
    expect(diff.moved.map((entry) => entry.tx_id)).toEqual(['policy'])
    expect(diff.spent).toBe(-600)
    expect(diff.rows).toEqual({ 'category:insurance': 900 })
  })
})
