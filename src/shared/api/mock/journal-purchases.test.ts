import { beforeEach, describe, expect, it } from 'vitest'

import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { attachments } from './card-purchases'
import { mockJournalPage, mockPurchasesFor, mockSearchPage } from './journal-purchases'

const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' }
const tx = (id: string, timestamp: string) => ({ payment: { meta: { id, timestamp } } }) as unknown as Transaction
const ids = (page: TxPage) => {
  const out: string[] = page.items.map((item) => (item as { payment: { meta: { id: string } } }).payment.meta.id)
  for (const placed of page.purchases ?? []) out.splice(placed.at, 0, placed.row.event_id)
  return out
}

beforeEach(() => attachments.clear())

describe('the journal mock with card purchases', () => {
  it('keeps the purchases a filter leaves room for, as the core does', () => {
    expect(mockPurchasesFor(emptyTxFilter(NOVEMBER))).toHaveLength(5)
    expect(mockPurchasesFor(emptyTxFilter({ ...NOVEMBER, kinds: ['topup'] }))).toEqual([])
    expect(mockPurchasesFor(emptyTxFilter({ ...NOVEMBER, with_fee: true }))).toEqual([])
    expect(
      mockPurchasesFor(emptyTxFilter({ ...NOVEMBER, category: 'groceries' }))
        .map((row) => row.event_id)
        .sort(),
    ).toEqual(['card-refund:mock-2', 'card:mock-2', 'card:mock-4'])
    expect(mockPurchasesFor(emptyTxFilter({ ...NOVEMBER, text: 'invented cafe' })).map((row) => row.event_id)).toEqual([
      'card:mock-1',
    ])
  })

  it('merges the operations and the purchases newest first and cuts the pages', () => {
    const rows = mockPurchasesFor(emptyTxFilter(NOVEMBER))
    const between = tx('op', rows[2].time.replace(/Z$/, '').concat('Z'))
    const whole = mockJournalPage([between], emptyTxFilter(NOVEMBER), 0, null, true)
    expect(whole.total).toBe(6)
    expect(ids(whole).indexOf('op')).toBe(2)
    expect(ids(mockJournalPage([between], emptyTxFilter(NOVEMBER), 2, 1, true))).toEqual(['op'])
    expect(mockJournalPage([between], emptyTxFilter(NOVEMBER), 0, 5, false)).toEqual({ items: [between], total: 1 })
    expect(
      ids(mockJournalPage([between], emptyTxFilter({ ...NOVEMBER, card_purchases: true }), 0, null, true)),
    ).not.toContain('op')
  })

  it('finds a purchase by its shop and by its price', () => {
    expect(ids(mockSearchPage([], 'invented cafe', 20))).toEqual(['card:mock-1'])
    expect(mockSearchPage([], 'invented', 2).total).toBe(2)
  })
})
