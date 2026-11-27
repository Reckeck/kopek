import { describe, expect, it } from 'vitest'

import { byDay, latestSync } from './sync'

describe('sync', () => {
  it('finds the latest sync of the paired devices', () => {
    expect(
      latestSync([
        { last_synced_at: '2026-11-17T10:00:00Z' },
        { last_synced_at: null },
        { last_synced_at: '2026-11-18T09:00:00Z' },
      ]),
    ).toBe('2026-11-18T09:00:00Z')
    expect(latestSync([{ last_synced_at: null }])).toBeNull()
  })

  it('groups the journal by day, newest first', () => {
    const groups = byDay([{ at: '2026-11-17T23:00:00' }, { at: '2026-11-18T14:02:00' }, { at: '2026-11-18T09:15:00' }])
    expect(groups.map((group) => [group.day, group.rows.length])).toEqual([
      ['2026-11-18', 2],
      ['2026-11-17', 1],
    ])
  })
})
