import { describe, expect, it } from 'vitest'

import { type SettingsPart, settingsPartShown } from './settings-parts'

const PARTS: SettingsPart[] = ['envelopes', 'fund', 'carry', 'bills']
const SIMPLE = { advanced: false, hasBills: false, hasFund: false, hasEnvelopes: false }
const listed = (context: typeof SIMPLE) => PARTS.filter((part) => settingsPartShown(part, context))

describe('plan sheet parts by level', () => {
  it('lists nothing extra at the simple level', () => {
    expect(listed(SIMPLE)).toEqual([])
  })

  it('adds envelopes, the fund and the carry-over at the advanced level', () => {
    expect(listed({ ...SIMPLE, advanced: true })).toEqual(['envelopes', 'fund', 'carry'])
  })

  it('keeps an emergency fund, envelopes and fixed bills the vault already has (D2)', () => {
    expect(listed({ ...SIMPLE, hasFund: true, hasBills: true, hasEnvelopes: true })).toEqual([
      'envelopes',
      'fund',
      'bills',
    ])
  })
})
