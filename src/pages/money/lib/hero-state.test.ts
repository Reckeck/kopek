import { describe, expect, it } from 'vitest'

import { heroCardClass, heroState, overBar, overrunAmount } from './hero-state'

const running = { past: false, resultOver: false, onPace: true }

describe('heroState', () => {
  it('is the result of a closed month', () => {
    expect(heroState({ ...running, past: true, left: null })).toBe('past-ok')
    expect(heroState({ ...running, past: true, resultOver: true, left: -5 })).toBe('past-over')
  })

  it('is over when nothing is left, whatever the pace says', () => {
    expect(heroState({ ...running, left: -391 })).toBe('over')
    expect(heroState({ ...running, onPace: false, left: -1 })).toBe('over')
  })

  it('keeps the in-pace and above-pace states while something is left', () => {
    expect(heroState({ ...running, left: 0 })).toBe('on-pace')
    expect(heroState({ ...running, left: null })).toBe('on-pace')
    expect(heroState({ ...running, onPace: false, left: 120 })).toBe('off-pace')
  })
})

describe('heroCardClass', () => {
  it('uses the success tint only when all is good', () => {
    expect(heroCardClass('on-pace')).toBe('bg-success-soft')
    expect(heroCardClass('past-ok')).toBe('bg-success-soft')
    expect(heroCardClass('over')).toBe('bg-warning-soft')
    expect(heroCardClass('past-over')).toBe('bg-destructive-soft')
  })
})

describe('overrunAmount', () => {
  it('drops the sign', () => {
    expect(overrunAmount('-391.00')).toBe('391.00')
    expect(overrunAmount(-391)).toBe('391')
    expect(overrunAmount('−391')).toBe('391')
    expect(overrunAmount('12')).toBe('12')
  })
})

describe('overBar', () => {
  it('puts the plan mark at the spent amount less the overrun', () => {
    expect(overBar(43113, -391)).toEqual({ spent: 43113, limit: 42722 })
    expect(overBar(100, -300)).toEqual({ spent: 100, limit: 0 })
  })
})
