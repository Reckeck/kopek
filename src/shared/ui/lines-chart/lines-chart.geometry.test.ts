import { describe, expect, it } from 'vitest'

import { linesGeometry, positionAt } from './lines-chart.geometry'

const series = [
  { key: 'now', label: 'now', tone: 'actual' as const, values: [1, 2, null, null] },
  { key: 'before', label: 'before', tone: 'reference' as const, dashed: true, values: [2, 4, 6, 8] },
]

describe('linesGeometry', () => {
  it('stops a line at its gap and runs the other to the end', () => {
    const { lines } = linesGeometry(series, 300)
    expect(lines[0].path.split('L')).toHaveLength(2)
    expect(lines[0].points[2]).toBeNull()
    expect(lines[1].path.split('L')).toHaveLength(4)
  })

  it('puts a larger value higher on the plot', () => {
    const { lines } = linesGeometry(series, 300)
    expect(lines[1].points[3]?.y).toBeLessThan(lines[1].points[0]?.y ?? 0)
  })

  it('spreads positions from the left edge of the plot to the right', () => {
    const geometry = linesGeometry(series, 300)
    expect(geometry.xOf(0)).toBeLessThan(geometry.xOf(3))
  })

  it('survives no series', () => {
    expect(linesGeometry([], 300).lines).toEqual([])
  })
})

describe('positionAt', () => {
  it('maps a pointer to the nearest position within the ends', () => {
    expect(positionAt(0, 10, 300)).toBe(0)
    expect(positionAt(300, 10, 300)).toBe(9)
    expect(positionAt(171, 11, 300)).toBe(5)
  })
})
