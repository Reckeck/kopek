// check-ui-ignore raw-color: the test feeds hex strings to the colour parser
import { describe, expect, it } from 'vitest'

import { ACCOUNT_COLORS, accountSwatches, normalizeColor } from './account-colors'

describe('account colours', () => {
  it('starts with «none» and offers the board tones', () => {
    expect(ACCOUNT_COLORS[0]).toBe('')
    expect(ACCOUNT_COLORS).toEqual(['', '#2e8b62', '#c98a1b', '#6b7a8f', '#8a5fa8', '#b3261e'])
    expect(accountSwatches('')).toEqual(ACCOUNT_COLORS)
  })

  it('keeps an own colour from before at the end, once', () => {
    expect(accountSwatches('#FACC15').at(-1)).toBe('#facc15')
    expect(accountSwatches('#2E8B62')).toEqual(ACCOUNT_COLORS)
  })

  it('reads anything but a hex as no colour', () => {
    expect(normalizeColor(' #ABC ')).toBe('#abc')
    expect(normalizeColor('red')).toBe('')
    expect(normalizeColor('var(--chart-bank)')).toBe('')
  })
})
