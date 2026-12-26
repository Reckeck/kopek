import { describe, expect, it } from 'vitest'

import { formatMoney } from './format'
import { legDecimals } from './leg-decimals'

describe('legDecimals: one precision rule for rows and headers', () => {
  it('drops the fraction of a whole sum only', () => {
    expect(legDecimals('60000')).toBe(0)
    expect(legDecimals(-158)).toBe(0)
    expect(legDecimals('157.5')).toBeUndefined()
    expect(legDecimals(0.0003)).toBeUndefined()
  })

  it('tolerates float noise of a summed header', () => {
    expect(legDecimals(0.1 + 0.2 + 0.7)).toBe(0)
  })

  it('never lets a header round what its row shows', () => {
    const row = formatMoney('157.5', { currency: 'usd', signed: true, decimals: legDecimals('157.5') })
    const header = formatMoney(157.5, { currency: 'usd', signed: true, decimals: legDecimals(157.5) })
    expect(header).toBe(row)
    expect(header).toMatch(/157[.,]50/)
    expect(formatMoney(0.0003, { currency: 'btc', decimals: legDecimals(0.0003) })).toMatch(/^0[.,]0003/)
  })
})
