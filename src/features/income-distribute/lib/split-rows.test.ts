import { describe, expect, it } from 'vitest'

import { cutRows, distributionRows, fillRest, rowProblem, rowsOfParts, rowsOfRule, type SplitRow } from './split-rows'

const card = { store: { id: 'card' } }
const savings = { store: { id: 'savings' } }
const rows: SplitRow[] = [
  { kind: 'sum', value: '60000', target: card },
  { kind: 'percent', value: '25', target: savings },
]
const preview = (remainder: string, cut: DistributionPreview['cut'] = []): DistributionPreview => ({
  amount: '100000',
  rows: [
    { row: distributionRows(rows)[0], amount: '60000' },
    { row: distributionRows(rows)[1], amount: '25000' },
    { row: distributionRows(rows)[2], amount: remainder },
  ],
  remainder,
  ask: false,
  cut,
})

describe('distribution editor rows', () => {
  it('books sums and shares as asked and the remainder last', () => {
    expect(distributionRows(rows)).toEqual([
      { kind: { sum: { amount: '60000' } }, target: card },
      { kind: { percent: { pct: '25' } }, target: savings },
      { kind: 'remainder', target: 'none' },
    ])
  })

  it('opens the stored parts without the remainder', () => {
    const parts = distributionRows(rows).map((row) => ({ ...row, amount: '1', status: 'done' }) as DistributionPart)
    expect(rowsOfParts(parts)).toEqual(rows)
  })

  it('fills what is left into the last row as a sum', () => {
    expect(fillRest(rows, preview('15000'))[1]).toEqual({ kind: 'sum', value: '40000', target: savings })
    expect(fillRest(rows, preview('0'))).toEqual(rows)
    // A row just added and still empty: the preview of the rows before it says what is left.
    const added: SplitRow[] = [...rows, { kind: 'sum', value: '', target: card }]
    expect(fillRest(added, preview('15000'))[2]).toEqual({ kind: 'sum', value: '15000', target: card })
  })

  it('sends a row cut by keep_on_card_min as the sum it was cut to', () => {
    const cut = preview('15000', [{ row_index: 1, by: '5000' }])
    cut.rows[1].amount = '20000'
    expect(cutRows(rows, cut)[1]).toEqual({ kind: 'sum', value: '20000', target: savings })
    expect(cutRows(rows, preview('15000'))).toEqual(rows)
  })

  it('refuses a row with no account, the income’s own one, no sum or a share over 100', () => {
    expect(rowProblem({ kind: 'sum', value: '1', target: { store: { id: '' } } }, 'main')).toBe('store')
    expect(rowProblem({ kind: 'sum', value: '1', target: { store: { id: 'main' } } }, 'main')).toBe('sameStore')
    expect(rowProblem({ kind: 'sum', value: '0', target: card }, 'main')).toBe('amount')
    expect(rowProblem({ kind: 'percent', value: '120', target: card }, 'main')).toBe('percent')
    expect(rowProblem({ kind: 'percent', value: '50', target: card }, 'main')).toBeNull()
  })
})

describe('a rule as editor rows', () => {
  it('keeps sums and shares with their targets, leaves the remainder out', () => {
    expect(
      rowsOfRule([
        { kind: { sum: { amount: '20000' } }, target: { store: { id: 'deposit' } } },
        { kind: { percent: { pct: '5' } }, target: { envelope: { id: 'trip' } } },
        { kind: 'remainder', target: 'none' },
      ]),
    ).toEqual([
      { kind: 'sum', value: '20000', target: { store: { id: 'deposit' } } },
      { kind: 'percent', value: '5', target: { envelope: { id: 'trip' } } },
    ])
  })
})
