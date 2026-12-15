import { describe, expect, it } from 'vitest'

import { unitPriceDecimals } from './unit-price'

describe('unitPriceDecimals', () => {
  it('keeps two places for an ordinary price', () => {
    for (const price of ['78', '1.2345', '0', '0.5', '0.25']) expect(unitPriceDecimals(price)).toBe(2)
  })

  it('shows what a small price is made of', () => {
    expect(unitPriceDecimals('0.00004')).toBe(5)
    expect(unitPriceDecimals('0.078')).toBe(3)
    expect(unitPriceDecimals('0.0784615384')).toBe(4)
    expect(unitPriceDecimals('-0.00004')).toBe(5)
  })
})
