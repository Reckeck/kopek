import { describe, expect, it } from 'vitest'

import { regularViewOf } from './regular-views'

describe('regularViewOf', () => {
  it('reads a known view and falls back to the list', () => {
    expect(regularViewOf('calendar')).toBe('calendar')
    expect(regularViewOf('reminders')).toBe('reminders')
    expect(regularViewOf(undefined)).toBe('list')
    expect(regularViewOf('nope')).toBe('list')
  })
})
