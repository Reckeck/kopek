import { describe, expect, it } from 'vitest'

import { lineOf, ruleError, ruleLines, sameRule, sharesTotal, toRule, withLine } from './pot-rule'

const stored: PutAsideRule = {
  pots: [
    { pot: 'fund', share: '50', fixed: null },
    { pot: 'goal:trip', share: null, fixed: '3000.00' },
  ],
}

describe('the put-aside rule in the plan dialog', () => {
  it('reads the stored rule as lines and writes the same rule back', () => {
    const lines = ruleLines(stored)
    expect(lines).toEqual([
      { pot: 'fund', mode: 'share', value: '50' },
      { pot: 'goal:trip', mode: 'fixed', value: '3000' },
    ])
    expect(toRule(lines)).toEqual({
      pots: [
        { pot: 'fund', share: '50', fixed: null },
        { pot: 'goal:trip', share: null, fixed: '3000' },
      ],
    })
    expect(ruleLines(null)).toEqual([])
  })

  it('gives a pot without a line a blank share and adds the line on the first change', () => {
    expect(lineOf([], 'envelope:tax')).toEqual({ pot: 'envelope:tax', mode: 'share', value: '' })
    const lines = withLine(ruleLines(stored), 'envelope:tax', { value: '20' })
    expect(lines.at(-1)).toEqual({ pot: 'envelope:tax', mode: 'share', value: '20' })
    expect(withLine(lines, 'fund', { mode: 'fixed' })[0]).toEqual({ pot: 'fund', mode: 'fixed', value: '50' })
  })

  it('leaves blank and zero lines out of the rule, so they do not count as a change', () => {
    const lines = withLine(withLine(ruleLines(stored), 'envelope:tax', { value: '' }), 'goal:car', { value: '0' })
    expect(toRule(lines).pots).toHaveLength(2)
    expect(sameRule(lines, ruleLines(stored))).toBe(true)
    expect(sameRule(withLine(lines, 'fund', { value: '40' }), ruleLines(stored))).toBe(false)
  })

  it('adds the shares up and refuses what the core would', () => {
    const lines = withLine(ruleLines(stored), 'envelope:tax', { value: '20,5' })
    expect(sharesTotal(lines)).toBe(70.5)
    expect(ruleError(lines)).toBeNull()
    expect(ruleError(withLine(lines, 'envelope:tax', { value: '60' }))).toBe('sum')
    expect(ruleError(withLine(lines, 'envelope:tax', { value: '120' }))).toBe('share')
    expect(ruleError(withLine(lines, 'envelope:tax', { value: 'abc' }))).toBe('value')
    expect(ruleError(withLine(lines, 'goal:trip', { value: '250000' }))).toBeNull()
  })
})
