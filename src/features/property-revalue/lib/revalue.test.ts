import { describe, expect, it } from 'vitest'

import { capitalMove, followsInflation, unitPriceOf, worthNow } from './revalue'

const value = (unit: string | null, quantity = '1') => ({ unit_price: unit, quantity }) as PropertyValue

describe('revalue', () => {
  it("reads today's worth as the unit price times the quantity", () => {
    expect(worthNow(value('3241000'))).toBe('3241000')
    expect(worthNow(value('500', '2'))).toBe('1000')
    expect(worthNow(value(null))).toBeNull()
  })

  it('turns a whole value into a unit price', () => {
    expect(unitPriceOf('3300000', '1')).toBe('3300000')
    expect(unitPriceOf('1000', '3')).toBe('333.33')
  })

  it('says how the capital moves', () => {
    expect(capitalMove('3241000', '3300000')).toEqual({ way: 'up', amount: '59000' })
    expect(capitalMove('3241000', '3000000')).toEqual({ way: 'down', amount: '241000' })
    expect(capitalMove('100', '100')).toEqual({ way: 'same', amount: '0' })
    expect(capitalMove(null, '100')).toBeNull()
    expect(capitalMove('100', '')).toBeNull()
  })

  it('knows a rule without its own percent follows inflation', () => {
    expect(followsInflation({ pct_per_year: null, floor: null })).toBe(true)
    expect(followsInflation({ pct_per_year: '-10', floor: null })).toBe(false)
    expect(followsInflation(null)).toBe(false)
  })
})
