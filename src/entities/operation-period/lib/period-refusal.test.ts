import { describe, expect, it } from 'vitest'

import { periodRefusalKey } from './period-refusal'

describe('a refused save under «За что»', () => {
  it('maps the core period refusals of INVALID_INPUT by their text', () => {
    expect(periodRefusalKey({ code: 'INVALID_INPUT', message: 'the period does not match its kind' })).toBe(
      'period.error.notNormal',
    )
    expect(periodRefusalKey('INVALID_INPUT: a period must not end before it starts')).toBe(
      'period.error.endBeforeStart',
    )
    expect(periodRefusalKey({ code: 'INVALID_INPUT', message: 'a period date must look like YYYY-MM-DD' })).toBe(
      'period.error.badDate',
    )
    expect(periodRefusalKey({ code: 'INVALID_INPUT', message: 'only an income or an expense has a period' })).toBe(
      'period.error.kind',
    )
    expect(periodRefusalKey({ code: 'INVALID_INPUT', message: 'the shares do not add up to the amount' })).toBe(
      'period.error.spread',
    )
  })

  it('maps the stable distribution codes and leaves the rest to the generic alert', () => {
    expect(periodRefusalKey({ code: 'DISTRIBUTION_OVER_ALLOCATED', message: '' })).toBe(
      'distribution.error.overAllocated',
    )
    expect(periodRefusalKey({ code: 'LINKED_TO_INCOME', message: '' })).toBe('distribution.error.linkedToIncome')
    expect(periodRefusalKey({ code: 'INVALID_INPUT', message: 'pick a wallet' })).toBeNull()
    expect(periodRefusalKey({ code: 'MISSING', message: 'transaction' })).toBeNull()
    expect(periodRefusalKey(null)).toBeNull()
  })
})
