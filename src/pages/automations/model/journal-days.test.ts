import { describe, expect, it } from 'vitest'

import { groupByDay, runMark, shows } from './journal-days'

const entry = (at: string, status: JournalStatus, wait_id: string | null = null): JournalEntry => ({
  id: at,
  kind: 'scheme',
  source_id: 's',
  name: 'n',
  at,
  status,
  money: { amount: null, currency: null } as unknown as CardMoney,
  wait_id,
  note: '',
  tx_ids: [],
})

describe('journal days', () => {
  it('groups the runs by local day, today and yesterday by name', () => {
    const now = new Date(2026, 10, 26, 12)
    const days = groupByDay(
      [
        entry(new Date(2026, 10, 26, 10).toISOString(), 'done'),
        entry(new Date(2026, 10, 25, 9).toISOString(), 'failed'),
        entry(new Date(2026, 10, 20, 9).toISOString(), 'done'),
      ],
      now,
    )
    expect(days.map((day) => day.label)).toEqual([
      { relative: 'today' },
      { relative: 'yesterday' },
      { day: expect.any(String) },
    ])
  })

  it('marks and filters a run by what it needs from the user', () => {
    expect(runMark(entry('2026-11-26T10:00:00Z', 'asking', 'w'))).toBe('wait')
    expect(runMark(entry('2026-11-26T10:00:00Z', 'failed'))).toBe('error')
    expect(runMark(entry('2026-11-26T10:00:00Z', 'rejected'))).toBe('skip')
    expect(shows(entry('2026-11-26T10:00:00Z', 'done'), 'waiting')).toBe(false)
    expect(shows(entry('2026-11-26T10:00:00Z', 'failed'), 'errors')).toBe(true)
    expect(shows(entry('2026-11-26T10:00:00Z', 'done'), 'done')).toBe(true)
    expect(shows(entry('2026-11-26T10:00:00Z', 'cancelled'), 'skipped')).toBe(true)
    expect(shows(entry('2026-11-26T10:00:00Z', 'rejected'), 'skipped')).toBe(true)
    expect(shows(entry('2026-11-26T10:00:00Z', 'failed'), 'skipped')).toBe(false)
  })
})
