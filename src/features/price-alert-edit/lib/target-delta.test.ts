import { describe, expect, it } from 'vitest'

import { targetDelta } from './target-delta'

describe('targetDelta', () => {
  it('is positive above the price and negative below it', () => {
    expect(targetDelta(100, '110')).toBeCloseTo(10)
    expect(targetDelta(100, '90')).toBeCloseTo(-10)
  })

  it('is null without a price or a level', () => {
    expect(targetDelta(null, '110')).toBeNull()
    expect(targetDelta(0, '110')).toBeNull()
    expect(targetDelta(100, '')).toBeNull()
  })
})
