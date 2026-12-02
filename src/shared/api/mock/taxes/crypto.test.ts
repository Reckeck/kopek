import { describe, expect, it } from 'vitest'

import { cryptoGain } from './crypto'

describe('mock crypto gain', () => {
  it('sums the rows to the gain, flags the unknown cost and names the method', () => {
    const gain = cryptoGain(2026, 'fifo')
    expect(gain.rows.map((row) => row.gain)).toEqual(['29500', '-10400', '150000'])
    expect(gain.rows.reduce((sum, row) => sum + Number(row.gain), 0)).toBe(Number(gain.gain))
    expect([gain.profit, gain.loss, gain.gain]).toEqual(['179500', '-10400', '169100'])
    expect(gain.unknown_cost).toBe(1)
    expect(gain.tax).toBe('21983')
    expect(gain.method).toBe('fifo')
    expect(gain.by_asset.map((asset) => asset.asset)).toEqual(['btc', 'eth', 'sol'])
  })

  it('takes the cost of the first sale by the average of its lots when asked', () => {
    const gain = cryptoGain(2026, 'average_cost')
    expect(gain.method).toBe('average_cost')
    expect(gain.rows.map((row) => row.gain)).toEqual(['17500', '-10400', '150000'])
  })

  it('shares the 2 400 000 threshold with the earlier bases of the year', () => {
    const gain = cryptoGain(2026, 'fifo', 2_300_000)
    expect(gain.scale).toEqual({ base_low: '100000', base_high: '69100', tax_low: '13000', tax_high: '10365' })
    expect(gain.tax).toBe('23365')
  })
})
