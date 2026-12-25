import { describe, expect, it } from 'vitest'

import { optionalBar, optionalScale } from './optional-bar'

describe('optionalBar', () => {
  it('scales every bar by the biggest sum, shown or rest', () => {
    const scale = optionalScale({ top: [{ actual: 50 }, { actual: 200 }], rest: [{ actual: 400 }] } as never)
    expect(scale).toBe(400)
    expect(optionalBar({ actual: 100, baseline: null }, scale)).toEqual({ fill: 25, marker: null, over: false })
  })

  it('puts the baseline on the same scale and flags the excess', () => {
    expect(optionalBar({ actual: 300, baseline: 100 }, 400)).toEqual({ fill: 75, marker: 25, over: true })
    expect(optionalBar({ actual: 50, baseline: 100 }, 400)).toEqual({ fill: 12.5, marker: 25, over: false })
  })

  it('keeps a baseline of zero at the start and survives an empty block', () => {
    expect(optionalBar({ actual: 10, baseline: 0 }, 10)).toEqual({ fill: 100, marker: 0, over: true })
    expect(optionalBar({ actual: 0, baseline: null }, 0)).toEqual({ fill: 0, marker: null, over: false })
  })
})
