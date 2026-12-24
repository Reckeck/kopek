import { describe, expect, it } from 'vitest'

import { byDay, latestSync } from './sync'

describe('sync', () => {
  it('takes the last successful sync from the journal', () => {
    expect(
      latestSync([
        { at: '2026-11-19T10:00:00Z', outcome: 'failed' },
        { at: '2026-11-18T09:00:00Z', outcome: 'applied' },
        { at: '2026-11-18T12:00:00Z', outcome: 'declined' },
        { at: '2026-11-17T10:00:00Z', outcome: 'sent' },
      ]),
    ).toBe('2026-11-18T09:00:00Z')
    expect(latestSync([{ at: '2026-11-19T10:00:00Z', outcome: 'failed' }])).toBeNull()
    expect(latestSync([])).toBeNull()
  })

  it('groups the journal by day, newest first', () => {
    const groups = byDay([{ at: '2026-11-17T23:00:00' }, { at: '2026-11-18T14:02:00' }, { at: '2026-11-18T09:15:00' }])
    expect(groups.map((group) => [group.day, group.rows.length])).toEqual([
      ['2026-11-18', 2],
      ['2026-11-17', 1],
    ])
  })
})
