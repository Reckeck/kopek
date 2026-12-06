import { describe, expect, it } from 'vitest'

import { isMainView, regularViewOf } from './regular-views'

describe('regularViewOf', () => {
  it('reads a known view and falls back to the list', () => {
    expect(regularViewOf('utilities')).toBe('utilities')
    expect(regularViewOf('reminders')).toBe('reminders')
    expect(regularViewOf('calendar')).toBe('calendar')
    expect(regularViewOf(undefined)).toBe('list')
    expect(regularViewOf('payments')).toBe('list')
  })

  it('takes the list and the calendar for the page itself, the rest for views over it', () => {
    expect(isMainView('list')).toBe(true)
    expect(isMainView('calendar')).toBe(true)
    expect(isMainView('utilities')).toBe(false)
    expect(isMainView('reminders')).toBe(false)
  })
})
