import { describe, expect, it } from 'vitest'

import { analyticsContext } from '../market'
import { median, mockFlowRowDays, mockMonthFlow } from './month-flow'

const thisMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

describe('mock month flow', () => {
  it('takes the median, not the mean', () => {
    expect(median([9000, 30000, 11000])).toBe(11000)
    expect(median([1, 3])).toBe(2)
    expect(median([])).toBeNull()
  })

  it('cuts the income into its uses without a remainder', () => {
    const flow = mockMonthFlow(thisMonth(), 'period', analyticsContext())
    expect(flow.groups.map((group) => group.kind)).toEqual(['income', 'fixed', 'put_aside', 'flexible', 'other'])
    const planned = (kind: FlowGroupKind) => Number(flow.groups.find((group) => group.kind === kind)?.planned)
    expect(planned('fixed') + planned('put_aside') + planned('flexible')).toBeCloseTo(planned('income'), 1)
    expect(flow.running).toBe(true)
    expect(flow.cumulative).toHaveLength(flow.days_total)
    expect(flow.cumulative[flow.days_total - 1].spent === null).toBe(flow.days_elapsed < flow.days_total)
  })

  it('frames the usual pace by its lowest and highest month', () => {
    for (const day of mockMonthFlow(thisMonth(), 'period', analyticsContext()).cumulative) {
      if (day.usual === null) expect([day.usual_low, day.usual_high]).toEqual([null, null])
      else {
        expect(Number(day.usual_low)).toBeLessThanOrEqual(Number(day.usual))
        expect(Number(day.usual_high)).toBeGreaterThanOrEqual(Number(day.usual))
      }
    }
  })

  it('gives a category its own days and refuses an unknown key', () => {
    const month = thisMonth()
    expect(mockFlowRowDays(month, 'flexible', 'period', analyticsContext())).toEqual(
      mockMonthFlow(month, 'period', analyticsContext()).cumulative,
    )
    expect(() => mockFlowRowDays(month, 'nonsense', 'period', analyticsContext())).toThrow('INVALID_INPUT')
  })
})
