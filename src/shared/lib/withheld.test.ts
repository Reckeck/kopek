import { describe, expect, it } from 'vitest'

import { grossOf, rateOf, withheldFromGross } from './withheld'

describe('withheld tax math', () => {
  it('gross is what arrived plus the tax', () => {
    expect(grossOf('87000', '13000')).toBe('100000')
    expect(grossOf('87000', 'x')).toBeNull()
  })

  it('the rate is the share of the gross, two places', () => {
    expect(rateOf('87000', '13000')).toBe('13')
    expect(rateOf('100000', '15000')).toBe('13.04')
    expect(rateOf('0', '0')).toBeNull()
  })

  it('the tax follows the typed gross and what arrived', () => {
    expect(withheldFromGross('100000', '87000')).toBe('13000')
    expect(withheldFromGross('80', '87')).toBeNull()
    expect(withheldFromGross('87', '87')).toBe('0')
  })
})
