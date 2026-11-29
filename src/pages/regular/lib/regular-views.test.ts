import { describe, expect, it } from 'vitest'

import { regularViewOf } from './regular-views'

describe('regularViewOf', () => {
  it('reads a known view and falls back to the calendar', () => {
    expect(regularViewOf('utilities')).toBe('utilities')
    expect(regularViewOf('reminders')).toBe('reminders')
    expect(regularViewOf(undefined)).toBe('calendar')
    expect(regularViewOf('list')).toBe('calendar')
  })
})
