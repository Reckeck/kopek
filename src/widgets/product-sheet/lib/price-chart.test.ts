import { describe, expect, it } from 'vitest'

import { pointPrice, priceChart } from './price-chart'

const point = (date: string, price: string, unit: string | null = null): ProductPricePoint => ({
  date,
  price,
  quantity: unit ? '2' : null,
  unit_price: unit,
  tx_id: date,
  place: null,
})

describe('product price chart', () => {
  it('reads the unit price when the quantity was said', () => {
    expect(pointPrice(point('2026-11-01', '200', '100'))).toBe('100')
    expect(pointPrice(point('2026-11-01', '95'))).toBe('95')
  })

  it('draws nothing for one purchase', () => {
    expect(priceChart({ currency: 'rub', points: [point('2026-11-01', '95')] }, 'Цена', (iso) => iso)).toBeNull()
    expect(priceChart(undefined, 'Цена', (iso) => iso)).toBeNull()
  })

  it('draws the line oldest first with the first and last dates under it', () => {
    const chart = priceChart(
      { currency: 'rub', points: [point('2026-10-01', '90'), point('2026-11-01', '95'), point('2026-12-01', '99')] },
      'Цена',
      (iso) => iso.slice(5),
    )
    expect(chart?.series[0]?.values).toEqual([90, 95, 99])
    expect(chart?.ticks).toEqual([
      { index: 0, text: '10-01' },
      { index: 2, text: '12-01' },
    ])
  })
})
