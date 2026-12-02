import { describe, expect, it } from 'vitest'

import { type SettingsPart, settingsPartShown } from './settings-parts'

const PARTS: SettingsPart[] = ['limits', 'envelopes', 'fund', 'carry', 'bills', 'goals', 'settings']
const SIMPLE = { advanced: false, hasBills: false, hasFund: false, hasEnvelopes: false }
const listed = (context: typeof SIMPLE) => PARTS.filter((part) => settingsPartShown(part, context))

describe('budget settings parts by level', () => {
  it('lists limits, goals and settings at the simple level', () => {
    expect(listed(SIMPLE)).toEqual(['limits', 'goals', 'settings'])
  })

  it('adds envelopes, the fund and the carry-over at the advanced level', () => {
    expect(listed({ ...SIMPLE, advanced: true })).toEqual(['limits', 'envelopes', 'fund', 'carry', 'goals', 'settings'])
  })

  it('keeps an emergency fund, envelopes and fixed bills the vault already has (D2)', () => {
    expect(listed({ ...SIMPLE, hasFund: true, hasBills: true, hasEnvelopes: true })).toEqual([
      'limits',
      'envelopes',
      'fund',
      'bills',
      'goals',
      'settings',
    ])
  })
})
