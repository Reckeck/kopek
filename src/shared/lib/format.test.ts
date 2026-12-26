import { describe, expect, it } from 'vitest'

import { formatMoney } from './format'

const tiny = (value: number | string, currency: string, extra: { signed?: boolean; decimals?: number } = {}) =>
  formatMoney(value, { currency, tiny: true, ...extra })

describe('formatMoney tiny', () => {
  it('shows a non-zero sum that rounds to zero as «<0,01»', () => {
    expect(tiny(0.004, 'rub')).toMatch(/^<0[.,]01 /)
    expect(tiny('0.003', 'usdt', { decimals: 2 })).toMatch(/^<0[.,]01 /)
  })

  it('keeps the sign', () => {
    expect(tiny(-0.004, 'usdt', { decimals: 2 })).toMatch(/^−<0[.,]01 /)
    expect(tiny(0.004, 'usd', { signed: true })).toMatch(/^\+<0[.,]01 /)
  })

  it('leaves zero, shown sums and fitting crypto places alone', () => {
    expect(tiny(0, 'rub')).toMatch(/^0[.,]00 /)
    expect(tiny(0.01, 'rub')).toMatch(/^0[.,]01 /)
    expect(tiny(0.005, 'rub')).toMatch(/^0[.,]01 /)
    expect(tiny(0.0003, 'btc')).toMatch(/^0[.,]0003 /)
  })

  it('uses one unit of the last place of a whole-sum precision', () => {
    expect(tiny(0.2, 'rub', { decimals: 0 })).toMatch(/^<1 /)
  })

  it('does nothing without the flag', () => {
    expect(formatMoney(0.004, { currency: 'rub' })).toMatch(/^0[.,]00 /)
  })
})
