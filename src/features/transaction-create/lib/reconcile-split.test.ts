import { describe, expect, it } from 'vitest'

import {
  emptySplitRow,
  minorDigits,
  type SplitRow,
  splitErrors,
  splitInputs,
  splitRest,
  spreadSplit,
} from './reconcile-split'

const row = (category: string, amount = '', manual = false): SplitRow => ({ category, amount, manual })
const amounts = (rows: SplitRow[]) => rows.map((each) => each.amount)

describe('reconcile split', () => {
  it('spreads the shortfall equally, the last row taking the remainder', () => {
    expect(amounts(spreadSplit('100', [row('food'), row('taxi'), row('cafe')], 2))).toEqual(['33.33', '33.33', '33.34'])
    expect(amounts(spreadSplit('350', [row('food'), row('taxi')], 2))).toEqual(['175', '175'])
    expect(amounts(spreadSplit('1001', [row('food'), row('taxi')], 0))).toEqual(['500', '501'])
  })

  it('one empty row takes the whole shortfall', () => {
    expect(amounts(spreadSplit('350', [emptySplitRow()], 2))).toEqual(['350'])
  })

  it('keeps a row typed by hand and spreads what it leaves over the others', () => {
    const spread = spreadSplit('1000', [row('food', '400', true), row('taxi', '1'), row('cafe', '2')], 2)
    expect(amounts(spread)).toEqual(['400', '300', '300'])
    expect(spread[0].manual).toBe(true)
  })

  it('gives 0 to the others when the typed rows take it all, and leaves all-typed rows alone', () => {
    expect(amounts(spreadSplit('100', [row('food', '150', true), row('taxi')], 2))).toEqual(['150', '0'])
    const typed = [row('food', '10', true), row('taxi', '20', true)]
    expect(spreadSplit('100', typed, 2)).toBe(typed)
  })

  it('checks that the rows add up to the shortfall and every row has a category', () => {
    expect(splitRest('100', [row('food', '60'), row('taxi', '30')])).toBe('10')
    const short = splitErrors('100', [row('food', '60'), row('', '30')])
    expect(short.rest).toBeTruthy()
    expect(short.rows[0].category).toBeNull()
    expect(short.rows[1].category).toBeTruthy()
    const even = splitErrors('100', [row('food', '60'), row('taxi', '40')])
    expect(even.rest).toBeNull()
    expect(even.rows.every((each) => !each.category && !each.amount)).toBe(true)
  })

  it('knows the minor unit of a currency', () => {
    expect(minorDigits('rub')).toBe(2)
    expect(minorDigits('JPY')).toBe(0)
    expect(minorDigits('btc')).toBe(8)
  })

  it('writes one payment per row with its category and amount', () => {
    const asset = { symbol: 'RUB', name: 'Ruble', coingecko_id: null, chain: 'fiat', contract: null } as AssetRef
    const inputs = splitInputs('card', { asset }, [row('food', '200'), row('taxi', '150')])
    expect(inputs).toMatchObject([
      { type: 'payment', store_id: 'card', amount: '200', common: { categories: ['food'] }, asset: { symbol: 'RUB' } },
      { type: 'payment', store_id: 'card', amount: '150', common: { categories: ['taxi'] } },
    ])
  })
})
