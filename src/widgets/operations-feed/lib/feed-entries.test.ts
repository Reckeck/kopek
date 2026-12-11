import { describe, expect, it } from 'vitest'

import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { mergeEntries, purchaseMatches, purchaseScopes } from './feed-entries'

const tx = (id: string, timestamp: string) => ({ payment: { meta: { id, timestamp } } }) as unknown as Transaction
const purchase = (id: string, time: string, over: Partial<CardPurchaseRow> = {}) =>
  ({
    event_id: id,
    time,
    shop: 'Invented Cafe',
    city: 'Invented City',
    store_name: 'Bybit',
    categories: [],
    ...over,
  }) as CardPurchaseRow

const TXS = [tx('a', '2026-12-05T10:00:00Z'), tx('b', '2026-12-03T10:00:00Z')]
const PURCHASES = [
  purchase('p1', '2026-12-06T10:00:00Z'),
  purchase('p2', '2026-12-04T10:00:00Z'),
  purchase('p3', '2026-12-01T10:00:00Z'),
]

describe('mergeEntries', () => {
  it('puts each purchase in its place by time', () => {
    expect(mergeEntries(TXS, PURCHASES, true).map((row) => row.id)).toEqual(['p1', 'a', 'p2', 'b', 'p3'])
  })

  it('holds back a purchase older than the last loaded operation while there are more to load', () => {
    expect(mergeEntries(TXS, PURCHASES, false).map((row) => row.id)).toEqual(['p1', 'a', 'p2', 'b'])
    expect(mergeEntries([], PURCHASES, false)).toEqual([])
    expect(mergeEntries([], PURCHASES, true)).toHaveLength(3)
  })
})

describe('purchaseScopes', () => {
  const month = { from: '2026-11-01', to: '2026-11-30' }

  it('asks for the period, the category and each chosen account', () => {
    expect(purchaseScopes(emptyTxFilter(month))).toEqual([month])
    expect(purchaseScopes(emptyTxFilter({ ...month, category: '' }))).toEqual([{ ...month, category: '' }])
    const scope = { store_ids: ['s1', 's2'], include_children: true }
    expect(purchaseScopes(emptyTxFilter({ ...month, scope, category: 'food' }))).toEqual([
      { ...month, category: 'food', store_id: 's1' },
      { ...month, category: 'food', store_id: 's2' },
    ])
  })

  it('asks for nothing where no purchase can be', () => {
    expect(purchaseScopes(emptyTxFilter())).toBeNull()
    expect(purchaseScopes(emptyTxFilter({ ...month, kinds: ['topup'] }))).toBeNull()
    expect(purchaseScopes(emptyTxFilter({ ...month, contact_id: 'c1' }))).toBeNull()
    expect(purchaseScopes(emptyTxFilter({ ...month, kinds: ['payment'] }))).toEqual([month])
  })
})

describe('purchaseMatches', () => {
  it('finds every word in the shop, the city, the wallet or the category', () => {
    const row = purchase('p', '2026-12-01T10:00:00Z', { categories: ['food'] })
    const name = () => 'Кафе'
    expect(purchaseMatches(row, ' ', name)).toBe(true)
    expect(purchaseMatches(row, 'cafe bybit', name)).toBe(true)
    expect(purchaseMatches(row, 'кафе', name)).toBe(true)
    expect(purchaseMatches(row, 'cafe market', name)).toBe(false)
  })
})
