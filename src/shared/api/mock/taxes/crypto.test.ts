import { describe, expect, it } from 'vitest'

import { cryptoGain } from './crypto'

describe('mock crypto gain', () => {
  it('sums the rows to the gain, flags the unknown cost and names the method', () => {
    const gain = cryptoGain(2026, '13', 'fifo')
    expect(gain.rows.map((row) => row.gain)).toEqual(['29500', '-10400', '0'])
    expect(gain.rows.reduce((sum, row) => sum + Number(row.gain), 0)).toBe(Number(gain.gain))
    expect([gain.profit, gain.loss, gain.gain]).toEqual(['29500', '-10400', '19100'])
    expect(gain.unknown_cost).toBe(1)
    expect(gain.tax).toBe('2483')
    expect(gain.method).toBe('fifo')
    expect(gain.by_asset.map((asset) => asset.asset)).toEqual(['btc', 'eth', 'sol'])
  })

  it('takes the cost of the first sale by the average of its lots when asked', () => {
    const gain = cryptoGain(2026, '13', 'average_cost')
    expect(gain.method).toBe('average_cost')
    expect(gain.rows.map((row) => row.gain)).toEqual(['17500', '-10400', '0'])
  })

  it('has no tax without the rate', () => {
    expect(cryptoGain(2026, undefined, 'fifo').tax).toBeUndefined()
  })
})
