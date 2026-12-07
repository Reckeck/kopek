import { describe, expect, it } from 'vitest'

import { hasPoints, openingPointsInput } from './opening-points'

describe('opening points', () => {
  it('books the points a programme already holds as an opening top-up of its own points', () => {
    const store = { id: 'prog', name: 'Спасибо', loyalty: { points_symbol: 'спасибо' } } as Store
    expect(openingPointsInput(store, ' 1500,5 ')).toMatchObject({
      type: 'topup',
      store_id: 'prog',
      amount: '1500.5',
      asset: { symbol: 'СПАСИБО', name: 'Спасибо', chain: null },
      common: { categories: ['opening_balance'] },
    })
  })

  it('books nothing for no points', () => {
    expect(hasPoints('')).toBe(false)
    expect(hasPoints('0')).toBe(false)
    expect(hasPoints('12')).toBe(true)
  })
})
