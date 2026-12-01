import { describe, expect, it } from 'vitest'

import { dateChanges, onDay } from './bulk-dates'

describe('bulk-dates', () => {
  it('moves the day and keeps the local time', () => {
    const moved = new Date(onDay('2026-11-18T09:30:00Z', '2026-11-02'))
    const was = new Date('2026-11-18T09:30:00Z')
    expect(moved.getDate()).toBe(2)
    expect(moved.getMonth()).toBe(10)
    expect([moved.getHours(), moved.getMinutes()]).toEqual([was.getHours(), was.getMinutes()])
  })

  it('leaves out operations already on that day and keeps a bad moment as it is', () => {
    const today = new Date('2026-11-02T12:00:00')
    const picked = [
      { id: 'same', timestamp: today.toISOString() },
      { id: 'other', timestamp: '2026-11-18T09:30:00Z' },
    ]
    expect(dateChanges(picked, '2026-11-02').map((change) => change.id)).toEqual(['other'])
    expect(onDay('garbage', '2026-11-02')).toBe('garbage')
  })
})
