import { describe, expect, it } from 'vitest'

import { entryTxs, mergeEntries, pageEntries, purchaseNetBase } from './list-entry'

const tx = (id: string, timestamp: string) => ({ payment: { meta: { id, timestamp } } }) as unknown as Transaction
const purchase = (id: string, time: string, value_base?: string) =>
  ({ event_id: id, time, value_base }) as unknown as CardPurchaseRow

const TXS = [tx('a', '2026-12-05T10:00:00Z'), tx('b', '2026-12-03T10:00:00Z')]

describe('pageEntries', () => {
  it('puts each purchase where the core placed it', () => {
    const page = {
      items: TXS,
      purchases: [
        { at: 0, row: purchase('p1', '2026-12-06T10:00:00Z') },
        { at: 2, row: purchase('p2', '2026-12-04T10:00:00Z') },
        { at: 9, row: purchase('p3', '2026-12-01T10:00:00Z') },
      ],
    }
    expect(pageEntries(page).map((row) => row.id)).toEqual(['p1', 'a', 'p2', 'b', 'p3'])
  })

  it('reads a page without purchases as before', () => {
    expect(pageEntries({ items: TXS }).map((row) => row.id)).toEqual(['a', 'b'])
  })
})

describe('mergeEntries', () => {
  it('puts the host’s purchases in their places by time, an operation first on the same moment', () => {
    const rows = mergeEntries(TXS, [purchase('p1', '2026-12-06T10:00:00Z'), purchase('p2', '2026-12-05T10:00:00Z')])
    expect(rows.map((row) => row.id)).toEqual(['p1', 'a', 'p2', 'b'])
    expect(entryTxs(rows)).toEqual(TXS)
  })
})

describe('purchaseNetBase', () => {
  it('counts a purchase as money out, a refund as money in, nothing without a rate', () => {
    expect(purchaseNetBase({ value_base: '52' })).toBe(-52)
    expect(purchaseNetBase({ value_base: '-52' })).toBe(52)
    expect(purchaseNetBase({})).toBeNull()
  })
})
