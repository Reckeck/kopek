import { describe, expect, it } from 'vitest'

import { partsSummary } from './tx-parts'

describe('partsSummary', () => {
  it('counts and sums the moved parts and folds the bar by kind of place', () => {
    const summary = partsSummary([
      { place: 'store', amount: 20000 },
      { place: 'envelope', amount: 6000 },
      { place: 'envelope', amount: 3000 },
      { place: 'none', amount: 91000 },
    ])
    expect(summary.moved).toBe(3)
    expect(summary.movedSum).toBe(29000)
    expect(summary.segments.map((segment) => [segment.place, segment.amount])).toEqual([
      ['store', 20000],
      ['envelope', 9000],
      ['none', 91000],
    ])
    expect(summary.segments[2].share).toBeCloseTo(91000 / 120000)
  })
})
