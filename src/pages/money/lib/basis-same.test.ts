import { describe, expect, it } from 'vitest'

import { readingsMatch } from './basis-same'

const figures = (income: number, spent: number) => ({ income, spent, saved: income - spent, currency: 'USD' })

describe('readingsMatch', () => {
  it('is true when income and spending agree', () => {
    expect(readingsMatch(figures(100, 40), figures(100, 40))).toBe(true)
  })
  it('is false when the income differs', () => {
    expect(readingsMatch(figures(100, 40), figures(0, 40))).toBe(false)
  })
  it('is false when the spending differs', () => {
    expect(readingsMatch(figures(100, 40), figures(100, 55))).toBe(false)
  })
  it('is null while either reading is loading', () => {
    expect(readingsMatch(null, figures(100, 40))).toBeNull()
    expect(readingsMatch(figures(100, 40), undefined)).toBeNull()
  })
})
