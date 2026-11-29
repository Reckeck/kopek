import { describe, expect, it } from 'vitest'

import { goalAfter } from './goal-money-way'

describe('goalAfter', () => {
  it('adds what is put aside and takes off what is given back', () => {
    expect(goalAfter('put', '12000', 5000)).toBe(17000)
    expect(goalAfter('take', '12000', 5000)).toBe(7000)
  })

  it('never goes under zero when more is given back than the goal holds', () => {
    expect(goalAfter('take', '3000', 5000)).toBe(0)
  })

  it('says nothing without a typed sum or a known saved amount', () => {
    expect(goalAfter('put', '12000', 0)).toBeNull()
    expect(goalAfter('take', null, 5000)).toBeNull()
  })
})
