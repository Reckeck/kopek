import { describe, expect, it } from 'vitest'

import { NOTICE_VIEWS, noticeViewOf, shownViews, viewQuery } from './notice-views'

describe('notice views', () => {
  it('shows the alerts only at the advanced level', () => {
    expect(shownViews(true)).toEqual([...NOTICE_VIEWS])
    expect(shownViews(false)).toEqual(['journal', 'reminders', 'settings'])
  })

  it('reads a shown view from the address, the journal otherwise', () => {
    expect(noticeViewOf('reminders', shownViews(false))).toBe('reminders')
    expect(noticeViewOf('alerts', shownViews(false))).toBe('journal')
    expect(noticeViewOf('alerts', shownViews(true))).toBe('alerts')
    expect(noticeViewOf(undefined, shownViews(true))).toBe('journal')
    expect(noticeViewOf('nope', shownViews(true))).toBe('journal')
  })

  it('leaves the journal without a view in the address', () => {
    expect(viewQuery('journal')).toEqual({})
    expect(viewQuery('settings')).toEqual({ view: 'settings' })
  })
})
