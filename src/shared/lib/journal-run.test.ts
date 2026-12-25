import { describe, expect, it } from 'vitest'

import { bookNote, journalDays, journalLink, journalOutcome } from './journal-run'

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
    expect(journalOutcome(entry({ status: 'skipped', note: 'not_happened' }))).toEqual({
      key: 'journalRun.notHappened',
    })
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

  describe('a failed run that could not use an account or a category', () => {
    const names = {
      store: (id: string) => (id === 'store-1' ? 'Т-Банк · Накопительный' : ''),
      category: (key: string) => (key === 'food' ? 'Еда' : ''),
    }
    const failed = (problem: JournalEntry['problem']) =>
      entry({ status: 'failed', note: 'Create an operation: store is archived: store-1', problem })

    it('names the archived account', () => {
      expect(journalOutcome(failed({ code: 'store_archived', id: 'store-1' }), names)).toEqual({
        key: 'journalRun.problem.store_archived',
        params: { name: 'Т-Банк · Накопительный' },
      })
    })
    it('names the category', () => {
      expect(journalOutcome(failed({ code: 'category_missing', id: 'food' }), names)).toEqual({
        key: 'journalRun.problem.category_missing',
        params: { name: 'Еда' },
      })
    })
    it('reads on without the id when the name is unknown', () => {
      expect(journalOutcome(failed({ code: 'store_missing', id: 'gone' }), names)).toEqual({
        key: 'journalRun.problem.store_missingUnnamed',
      })
      expect(journalOutcome(failed({ code: 'store_archived', id: 'store-1' }))).toEqual({
        key: 'journalRun.problem.store_archivedUnnamed',
      })
    })
    it('keeps the raw text for an error without a problem', () => {
      expect(journalOutcome(failed(undefined), names).key).toBe('journalRun.error')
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

// Q123 (owner 30.11): a skipped run booked later reads «записано позже · <day>»; a day booked some other way says why.
describe('a skipped run booked later', () => {
  const base = {
    id: 'run',
    kind: 'repeat',
    source_id: 'rent',
    name: 'Аренда',
    at: '2026-10-20T09:00:00',
    wait_id: null,
    tx_ids: [],
  }
  const row = (patch: Partial<JournalEntry>) =>
    ({ ...base, status: 'skipped', note: 'answered_no', money: {}, ...patch }) as JournalEntry

  it('says when it was booked', () => {
    const booked = row({ status: 'done', note: '', booked_late_at: '2026-11-30T12:00:00', tx_ids: ['tx'] })
    expect(journalOutcome(booked).key).toBe('journalRun.bookedLate')
    expect(journalOutcome(booked).params?.date).toMatch(/30/)
    expect(journalLink(booked)).toEqual({ kind: 'tx', id: 'tx' })
  })

  it('explains a day already booked', () => {
    expect(bookNote(row({ book: 'day_taken' }))).toBe('journalRun.dayTaken')
    expect(bookNote(row({ book: 'available' }))).toBeNull()
  })
})
