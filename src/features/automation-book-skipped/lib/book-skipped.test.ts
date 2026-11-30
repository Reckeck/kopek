import { describe, expect, it } from 'vitest'

import { bookedRunIds, bookedTxIds, canBook, startAmount } from './book-skipped'

const entry = (patch: Partial<JournalEntry> = {}) =>
  ({
    id: 'run-1',
    kind: 'repeat',
    source_id: 'rent',
    name: 'Аренда',
    at: '2026-10-20T09:00:00Z',
    status: 'skipped',
    money: { amount: '-300', currency: 'RUB' },
    wait_id: null,
    note: 'answered_no',
    tx_ids: [],
    ...patch,
  }) as JournalEntry

// Q123 (owner 30.11): a skipped run in the journal gets «Записать» unless its day is already booked.
describe('«Записать» on a skipped run', () => {
  it('is offered only when the core says the day is free', () => {
    expect(canBook(entry({ book: 'available' }))).toBe(true)
    expect(canBook(entry({ book: 'day_taken' }))).toBe(false)
    expect(canBook(entry())).toBe(false)
  })

  it('starts a differing amount from the row sum without its sign', () => {
    expect(startAmount(entry())).toBe('300')
    expect(startAmount(entry({ money: { amount: null, currency: null } as unknown as CardMoney }))).toBe('')
    expect(startAmount(null)).toBe('')
  })

  it('keeps the runs for the undo and the operations for «Открыть»', () => {
    const report = (id: string, created: string[]) => ({ run: { id, created } }) as unknown as RunReport
    const reports = [report('ask', []), report('yes', ['tx-1'])]
    expect(bookedRunIds(reports)).toEqual(['ask', 'yes'])
    expect(bookedTxIds(reports)).toEqual(['tx-1'])
  })
})
