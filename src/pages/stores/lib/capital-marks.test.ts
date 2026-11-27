import { describe, expect, it } from 'vitest'

import { capitalMarks } from './capital-marks'

const point = (month: string, net: number, crypto: number, property: number) =>
  ({ month, net: String(net), crypto: String(crypto), non_financial: String(property) }) as NetworthPoint

const points = [
  point('2026-04', 1000, 200, 500),
  point('2026-05', 970, 170, 500),
  point('2026-06', 975, 165, 500),
  point('2026-09', 1100, 165, 600),
]

describe('capitalMarks', () => {
  it('notes the biggest crypto fall and the biggest property move, in month order', () => {
    expect(capitalMarks(points, ['2026-05', '2026-06', '2026-09'])).toEqual([
      { kind: 'cryptoDrop', month: '2026-05', delta: -30 },
      { kind: 'property', month: '2026-09', delta: 100 },
    ])
  })

  it('skips months outside the shown range and moves under a hundredth of the capital', () => {
    expect(capitalMarks(points, ['2026-06'])).toEqual([])
  })
})
