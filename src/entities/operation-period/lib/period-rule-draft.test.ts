import { describe, expect, it } from 'vitest'

import { DEFAULT_CUSTOM, choiceOf, ruleChange, ruleOf } from './period-rule-draft'

describe('a default period rule draft', () => {
  it('opens a preset, a custom rule and none', () => {
    expect(choiceOf('prev_month').choice).toBe('prev_month')
    expect(choiceOf(undefined)).toEqual({ choice: '', custom: DEFAULT_CUSTOM })
    expect(choiceOf({ custom: { kind: 'half', offset: -1, half: 'second' } })).toEqual({
      choice: 'custom',
      custom: { kind: 'half', offset: -1, half: 'second' },
    })
  })

  it('builds the rule back, a half only for the half kind', () => {
    expect(ruleOf('this_month', DEFAULT_CUSTOM)).toBe('this_month')
    expect(ruleOf('', DEFAULT_CUSTOM)).toBeNull()
    expect(ruleOf('custom', { kind: 'quarter', offset: -1, half: 'first' })).toEqual({
      custom: { kind: 'quarter', offset: -1 },
    })
    expect(ruleOf('custom', { kind: 'half', offset: 0, half: 'first' })).toEqual({
      custom: { kind: 'half', offset: 0, half: 'first' },
    })
  })

  it('sends the new rule, a clear when it was taken off, nothing when it stayed, never both', () => {
    expect(ruleChange(undefined, 'prev_month')).toEqual({ period_rule: 'prev_month' })
    expect(ruleChange('prev_month', null)).toEqual({ clear_period_rule: true })
    expect(ruleChange('prev_month', 'prev_month')).toEqual({})
    expect(ruleChange(undefined, null)).toEqual({})
  })
})
