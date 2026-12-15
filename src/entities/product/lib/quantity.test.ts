import { describe, expect, it } from 'vitest'

import { lacksQuantity, needsQuantity } from './quantity'

describe('a purchase without a quantity', () => {
  it('is fine for a product counted in pieces or without a unit', () => {
    for (const unit of [undefined, '', 'шт', 'Шт.', 'pcs', 'piece']) expect(needsQuantity(unit)).toBe(false)
    expect(lacksQuantity({ quantity: null }, 'шт.')).toBe(false)
  })

  it('is a gap for a product sold by weight or volume', () => {
    expect(lacksQuantity({ quantity: null }, 'кг')).toBe(true)
    expect(lacksQuantity({ quantity: '0' }, 'л')).toBe(true)
    expect(lacksQuantity({ quantity: '0.5' }, 'кг')).toBe(false)
  })
})
