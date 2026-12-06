import { describe, expect, it } from 'vitest'

import { BOTTOM_FAB_CLASS, FAB_TOP_ZONE, fabHiddenAfterScroll, showsBottomFab } from './bottom-fab'

describe('bottom FAB', () => {
  it('is a 3.75rem circle, 1rem from the right and 1rem above the bar', () => {
    expect(BOTTOM_FAB_CLASS).toBe('absolute right-4 bottom-full mb-4 size-15 rounded-full')
  })

  it('shows on a section root and on an account page, not on other detail pages', () => {
    expect(showsBottomFab('money-operations', ['money-operations'])).toBe(true)
    expect(showsBottomFab('wallet', ['money-operations'])).toBe(true)
    expect(showsBottomFab('capital-asset', ['money-operations'])).toBe(false)
    expect(showsBottomFab(undefined, ['money-operations'])).toBe(false)
  })

  it('hides while scrolling down, returns on scroll up and near the top', () => {
    expect(fabHiddenAfterScroll(false, 200, 260)).toBe(true)
    expect(fabHiddenAfterScroll(true, 260, 200)).toBe(false)
    expect(fabHiddenAfterScroll(true, 300, FAB_TOP_ZONE)).toBe(false)
  })

  it('ignores a jitter smaller than the step', () => {
    expect(fabHiddenAfterScroll(true, 300, 296)).toBe(true)
    expect(fabHiddenAfterScroll(false, 300, 304)).toBe(false)
  })
})
