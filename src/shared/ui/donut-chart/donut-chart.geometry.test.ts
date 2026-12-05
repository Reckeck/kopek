import { describe, expect, it } from 'vitest'

import { donutArcs } from './donut-chart.geometry'

describe('donutArcs', () => {
  it('gives each slice its share and drops empty ones', () => {
    const arcs = donutArcs([
      { key: 'a', value: 75 },
      { key: 'b', value: 25 },
      { key: 'c', value: 0 },
    ])
    expect(arcs.map((arc) => arc.key)).toEqual(['a', 'b'])
    expect(arcs[0].share).toBeCloseTo(0.75)
    expect(arcs[1].share).toBeCloseTo(0.25)
  })

  it('draws a single slice as a closed ring', () => {
    const [arc] = donutArcs([{ key: 'a', value: 5 }])
    expect(arc.share).toBe(1)
    expect(arc.path.endsWith('Z')).toBe(true)
    expect(arc.path).not.toContain('NaN')
  })

  it('is empty for nothing to show', () => {
    expect(donutArcs([])).toEqual([])
    expect(donutArcs([{ key: 'a', value: 0 }])).toEqual([])
  })
})
