import { describe, expect, it } from 'vitest'

import { activeFilterCount, emptyTxFilter, txFilterFromQuery, txFilterToQuery } from './tx-filter'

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
