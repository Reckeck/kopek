import { describe, expect, it } from 'vitest'

import { regularViewOf } from './regular-views'

describe('regularViewOf', () => {
  it('reads a known part and nothing else', () => {
    expect(regularViewOf('utilities')).toBe('utilities')
    expect(regularViewOf('reminders')).toBe('reminders')
    expect(regularViewOf('calendar')).toBeNull()
    expect(regularViewOf(undefined)).toBeNull()
  })
})
