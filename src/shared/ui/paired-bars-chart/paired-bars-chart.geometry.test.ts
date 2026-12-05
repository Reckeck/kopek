import { describe, expect, it } from 'vitest'

import { pairedBarsGeometry } from './paired-bars-chart.geometry'

const items = [
  { label: 'Jan', first: 100, second: 60, net: 40 },
  { label: 'Feb', first: 50, second: 80, net: -30 },
]

describe('pairedBarsGeometry', () => {
  it('draws a bar per value, taller for the larger one, from the zero line', () => {
    const geometry = pairedBarsGeometry(items, 300)
    const [jan] = geometry.bands
    expect(jan.first.height).toBeGreaterThan(jan.second.height)
    expect(jan.first.y + jan.first.height).toBeCloseTo(geometry.zero)
  })

  it('puts a negative net under the zero line and joins the points', () => {
    const geometry = pairedBarsGeometry(items, 300)
    expect(geometry.bands[1].net?.y).toBeGreaterThan(geometry.zero)
    expect(geometry.netPath.startsWith('M')).toBe(true)
    expect(geometry.netPath).toContain('L')
  })

  it('draws no line without net values', () => {
    const geometry = pairedBarsGeometry([{ label: 'Jan', first: 1, second: 2 }], 300)
    expect(geometry.netPath).toBe('')
  })

  it('survives no items', () => {
    expect(pairedBarsGeometry([], 300).bands).toEqual([])
  })
})
