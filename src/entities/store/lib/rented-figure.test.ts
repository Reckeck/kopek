import { describe, expect, it } from 'vitest'

import { rentedFigureLabel } from './rented-figure'

const t = (key: string) => `t:${key}`
const home = (rented: boolean) => ({ property: { category: 'flat', rented } as PropertyInfo })

describe('the balance figure of a rented home (Q100b)', () => {
  it('reads «Аренда» for a rented home', () => {
    expect(rentedFigureLabel(home(true), t)).toBe('t:propertyRent.toggle')
  })

  it('keeps the money for an owned home, another property and a plain account', () => {
    expect(rentedFigureLabel(home(false), t)).toBeNull()
    expect(rentedFigureLabel({ property: { category: 'car', rented: true } as PropertyInfo }, t)).toBeNull()
    expect(rentedFigureLabel({ property: null }, t)).toBeNull()
    expect(rentedFigureLabel(null, t)).toBeNull()
  })
})
