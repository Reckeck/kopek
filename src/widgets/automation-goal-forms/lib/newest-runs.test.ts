import { describe, expect, it } from 'vitest'

import { newestRuns } from './newest-runs'

const run = (id: string, at: string, asOf: string | null = null) => ({ id, at, as_of: asOf }) as unknown as JournalEntry

describe('newest runs', () => {
  it('puts the newest day first, a back-dated run by its own day (owner, 30.11)', () => {
    const runs = [
      run('sep', '2026-11-30T10:00:00Z', '2026-09-21T09:00:00Z'),
      run('nov', '2026-11-21T09:00:00Z'),
      run('oct', '2026-11-30T10:00:01Z', '2026-10-21T09:00:00Z'),
      run('aug', '2026-11-30T10:00:02Z', '2026-08-21T09:00:00Z'),
    ]
    expect(newestRuns(runs, 3).map((entry) => entry.id)).toEqual(['nov', 'oct', 'sep'])
  })
})
