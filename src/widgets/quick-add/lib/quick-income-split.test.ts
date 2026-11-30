import { describe, expect, it } from 'vitest'

import { emptySplit, splitProblem, splitSave, splitTyped, startMode } from './quick-income-split'

const topup = { type: 'topup', store_id: 'card', amount: '120000' } as unknown as TransactionInput

describe('quick add income split (B9)', () => {
  it('nothing split saves as it is', () => {
    expect(splitSave(emptySplit(), topup)).toBeNull()
    expect(splitProblem(emptySplit(), '120000', 'card')).toBeNull()
  })

  it('«Пришло частями» sends the parts, the first account is the income’s', () => {
    const split = startMode('parts', 'card', '100000')
    split.parts[1] = { storeId: 'cash', amount: '20000' }
    expect(splitProblem(split, '120000', 'card')).toBeNull()
    expect(splitSave(split, topup)).toMatchObject({
      store_id: 'card',
      parts: [
        { store_id: 'card', amount: '100000' },
        { store_id: 'cash', amount: '20000' },
      ],
    })
    split.parts[1].amount = '19999'
    expect(splitProblem(split, '120000', 'card')).toBe('sum')
  })

  it('«Раскладываю сам» books the rows and the remainder in one call', () => {
    const split = startMode('distribute', 'card', '120000')
    expect(splitProblem(split, '120000', 'card')).toBe('store')
    split.rows = [{ kind: 'sum', value: '20000', target: { store: { id: 'deposit' } } }]
    expect(splitSave(split, topup)).toEqual({
      distribute: {
        input: topup,
        rows: [
          { kind: { sum: { amount: '20000' } }, target: { store: { id: 'deposit' } } },
          { kind: 'remainder', target: 'none' },
        ],
      },
    })
  })

  it('a switch asks only when rows were typed', () => {
    expect(splitTyped(startMode('parts', 'card', '1'))).toBe(false)
    expect(splitTyped(startMode('distribute', 'card', '1'))).toBe(false)
    const split = startMode('distribute', 'card', '1')
    split.rows[0].value = '5'
    expect(splitTyped(split)).toBe(true)
  })
})
