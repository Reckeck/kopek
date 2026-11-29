import { describe, expect, it } from 'vitest'

import { INOUT_CHART, inOutGeometry, inOutMonthAt } from './inout-chart'

const row = (month: string, inflow: string, outflow: string) => ({ month, inflow, outflow, tx_count: 1 })

describe('inOutGeometry', () => {
  const geometry = inOutGeometry([row('2026-10', '150000', '98000'), row('2026-11', '190000', '170000')], 520)
  it('steps the axis by round numbers from zero', () => {
    expect(geometry.ticks.map((tick) => tick.value)).toEqual([200000, 150000, 100000, 50000, 0])
    expect(geometry.ticks.at(-1)?.y).toBe(geometry.zero)
  })
  it('stands the inflow bar left of the outflow one, taller for more', () => {
    const [october] = geometry.bars
    expect(october.inflow.x).toBeLessThan(october.outflow.x)
    expect(october.inflow.height).toBeGreaterThan(october.outflow.height)
  })
})

describe('inOutMonthAt', () => {
  it('finds the slot under the pointer', () => {
    expect(inOutMonthAt(INOUT_CHART.left + 1, 6, 50)).toBe(0)
    expect(inOutMonthAt(INOUT_CHART.left + 260, 6, 50)).toBe(5)
    expect(inOutMonthAt(10, 6, 50)).toBeNull()
  })
})
