import { describe, expect, it } from 'vitest'

import { debtGeometry, debtMarkers, debtMonth } from './debt-chart'
import type { DebtMove } from './debt-moves'

const at = (day: string) => new Date(`${day}T12:00:00`).toISOString()
const moves: DebtMove[] = [
  { at: at('2026-11-02'), effect: 'lend', value: 10000, change: 10000 },
  { at: at('2026-11-16'), effect: 'collect', value: 5000, change: -5000 },
]

describe('debt chart', () => {
  it('walks the debt back to the 1st and forward day by day up to today', () => {
    const days = debtMonth(moves, 5620, '2026-11-18')
    expect(days).toHaveLength(30)
    expect(days[0]?.balance).toBe(620)
    expect(days[1]?.balance).toBe(10620)
    expect(days[15]?.balance).toBe(5620)
    expect(days[17]?.balance).toBe(5620)
    expect(days[18]?.balance).toBeNull()
  })

  it('numbers the month operations by their day', () => {
    const markers = debtMarkers(debtMonth(moves, 5620, '2026-11-18'))
    expect(markers.map((marker) => [marker.index, marker.day, marker.move.effect])).toEqual([
      [1, 2, 'lend'],
      [2, 16, 'collect'],
    ])
  })

  it('draws steps with room over the top and stops at today', () => {
    const days = debtMonth(moves, 5000, '2026-11-18')
    const chart = debtGeometry(days, debtMarkers(days))
    expect(chart?.points.filter(Boolean)).toHaveLength(18)
    expect(chart?.ticks[0]?.value).toBeGreaterThan(10000)
    expect(chart?.markers).toHaveLength(2)
  })
})
