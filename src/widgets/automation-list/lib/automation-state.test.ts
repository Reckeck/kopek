import { describe, expect, it } from 'vitest'

import { activeCount, failedCount } from './automation-state'

const run = (source: string, at: string, status: JournalStatus) =>
  ({ kind: 'repeat', source_id: source, at, status }) as JournalEntry

describe('activeCount', () => {
  it('counts the automations switched on', () => {
    expect(activeCount([{ active: true }, { active: false }, { active: true }] as MineItem[])).toBe(2)
  })
})

describe('failedCount', () => {
  it('counts an automation by its newest run only', () => {
    const entries = [
      run('a', '2026-12-01T10:00:00Z', 'failed'),
      run('a', '2026-12-02T10:00:00Z', 'done'),
      run('b', '2026-12-01T10:00:00Z', 'done'),
      run('b', '2026-12-03T10:00:00Z', 'partial'),
      run('c', '2026-12-03T10:00:00Z', 'failed'),
    ]
    expect(failedCount(entries)).toBe(2)
  })

  it('is zero without runs', () => {
    expect(failedCount([])).toBe(0)
  })
})
