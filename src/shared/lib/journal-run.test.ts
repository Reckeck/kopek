import { describe, expect, it } from 'vitest'

import { journalDays, journalLink, journalOutcome } from './journal-run'

const entry = (patch: Partial<JournalEntry> = {}): JournalEntry => ({
  id: 'run-1',
  kind: 'repeat',
  source_id: 'wf-1',
  name: 'Премия',
  at: '2026-11-29T10:00:00Z',
  status: 'done',
  money: {
    amount: null,
    currency: null,
    from_store: null,
    to_store: null,
    from_contact: null,
    to_contact: null,
    category: null,
  },
  wait_id: null,
  note: '',
  tx_ids: [],
  ...patch,
})

describe('journalLink', () => {
  it('opens the question of a run that waits', () => {
    expect(journalLink(entry({ status: 'asking', wait_id: 'wait-1' }))).toEqual({ kind: 'question', waitId: 'wait-1' })
  })
  it('opens the first operation a run booked', () => {
    expect(journalLink(entry({ tx_ids: ['tx-1', 'tx-2'] }))).toEqual({ kind: 'tx', id: 'tx-1' })
  })
  it('opens the rule of a run that booked nothing', () => {
    expect(journalLink(entry({ status: 'failed', note: 'boom' }))).toEqual({ kind: 'rule' })
  })
})

describe('journalOutcome', () => {
  it('says the user answered «no»', () => {
    expect(journalOutcome(entry({ status: 'skipped', note: 'answered_no' }))).toEqual({ key: 'journalRun.answeredNo' })
  })
  it('names a cancelled run', () => {
    expect(journalOutcome(entry({ status: 'cancelled' }))).toEqual({ key: 'automations.status.cancelled' })
  })
  it('tells why a run never ran', () => {
    expect(journalOutcome(entry({ status: 'skipped', note: 'off' }))).toEqual({ key: 'journalRun.dropped.off' })
    expect(journalOutcome(entry({ status: 'rejected' }))).toEqual({ key: 'journalRun.noMoney' })
    expect(journalOutcome(entry({ status: 'stopped' }))).toEqual({ key: 'journalRun.unmet' })
  })
  it('shows the error of a failed run', () => {
    expect(journalOutcome(entry({ status: 'failed', note: 'no account' }))).toEqual({
      key: 'journalRun.error',
      params: { reason: 'no account' },
    })
  })
})

describe('journalDays', () => {
  it('puts the booked day first for a run made «задним числом»', () => {
    expect(journalDays(entry({ as_of: '2026-08-05T09:00:00Z' }))).toEqual({
      about: '2026-08-05T09:00:00Z',
      recorded: '2026-11-29T10:00:00Z',
    })
  })
  it('keeps the run day for any other run', () => {
    expect(journalDays(entry())).toEqual({ about: '2026-11-29T10:00:00Z', recorded: null })
  })
})
