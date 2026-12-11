import { describe, expect, it } from 'vitest'

import { activeFilterCount, emptyTxFilter, propertyTxFilter, txFilterFromQuery, txFilterToQuery } from './tx-filter'

describe('tx filter query', () => {
  it('round-trips «without a subcategory» (category_exact)', () => {
    const filter = emptyTxFilter({ category: 'groceries', category_exact: true })
    const query = txFilterToQuery(filter)
    expect(query.cat).toBe('groceries')
    expect(query.exact).toBe('1')
    expect(txFilterFromQuery(query)).toEqual(filter)
  })

  it('leaves category_exact out for a plain category', () => {
    const query = txFilterToQuery(emptyTxFilter({ category: 'groceries' }))
    expect(query.exact).toBeUndefined()
    expect(txFilterFromQuery(query)?.category_exact).toBeUndefined()
  })

  it('drops exact without a category', () => {
    expect(txFilterFromQuery({ exact: '1', q: 'x' })?.category_exact).toBeUndefined()
  })
})

describe('tx filter asset', () => {
  it('round-trips the currency of an operation', () => {
    const filter = emptyTxFilter({ asset: 'USD' })
    expect(txFilterToQuery(filter).asset).toBe('USD')
    expect(txFilterFromQuery(txFilterToQuery(filter))).toEqual(filter)
    expect(activeFilterCount(filter)).toBe(1)
  })

  it('is no filter when the asset is absent', () => {
    expect(txFilterToQuery(emptyTxFilter()).asset).toBeUndefined()
    expect(txFilterFromQuery({})).toBeNull()
  })
})

describe('tx filter property', () => {
  it('round-trips the property of an operation', () => {
    const filter = propertyTxFilter('flat-1')
    expect(txFilterToQuery(filter).property).toBe('flat-1')
    expect(txFilterFromQuery(txFilterToQuery(filter))).toEqual(filter)
    expect(activeFilterCount(filter)).toBe(1)
  })
})

describe('tx filter «За период»', () => {
  it('round-trips the period span next to the money dates', () => {
    const filter = emptyTxFilter({
      from: '2026-11-01',
      to: '2026-11-30',
      period: { from: '2026-10-01', to: '2026-10-31' },
    })
    expect(txFilterToQuery(filter)).toMatchObject({ pfrom: '2026-10-01', pto: '2026-10-31', from: '2026-11-01' })
    expect(txFilterFromQuery(txFilterToQuery(filter))).toEqual(filter)
    expect(activeFilterCount(filter)).toBe(2)
  })
})

describe('tx filter «Покупки по карте»', () => {
  it('round-trips in the address and counts as a condition', () => {
    const filter = emptyTxFilter({ from: '2026-11-01', to: '2026-11-30', card_purchases: true })
    expect(txFilterToQuery(filter)).toMatchObject({ card: '1' })
    expect(txFilterFromQuery(txFilterToQuery(filter))).toEqual(filter)
    expect(activeFilterCount(filter)).toBe(2)
    expect(txFilterToQuery(emptyTxFilter()).card).toBeUndefined()
  })
})
