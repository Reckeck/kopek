import { describe, expect, it } from 'vitest'

import { emptyFeedUser, feedUserCount, lockedKinds, mergeFeedFilter, offeredFilters } from './feed-filter'

const account = { scope: { store_ids: ['s1'], include_children: true } }

describe('feed filter', () => {
  it('locks what the scope fixes', () => {
    expect([...lockedKinds(account)]).toEqual(['account'])
    expect([...lockedKinds({ category: 'food', from: '2026-12-01', to: '2026-12-31' })]).toEqual(['period', 'category'])
    expect([...lockedKinds({ category: '' })]).toEqual(['category'])
    expect([...lockedKinds({ contact_id: 'c1' })]).toEqual([])
  })

  it('offers the host chips less the locked ones, in the host order', () => {
    expect(offeredFilters(account, ['period', 'category', 'account', 'search'])).toEqual([
      'period',
      'category',
      'search',
    ])
    expect(offeredFilters({}, ['search', 'period'])).toEqual(['search', 'period'])
    expect(offeredFilters(account, [])).toEqual([])
  })

  it('never lets the user leave the scope', () => {
    const user = {
      ...emptyFeedUser(),
      scope: { store_ids: ['other'], include_children: true },
      category: 'taxi',
      text: ' grab ',
    }
    const merged = mergeFeedFilter(account, user)
    expect(merged.scope.store_ids).toEqual(['s1'])
    expect(merged.category).toBe('taxi')
    expect(merged.text).toBe('grab')
  })

  it('narrows inside the scope and keeps the scope fields the user has no chip for', () => {
    const merged = mergeFeedFilter({ contact_id: 'c1' }, { ...emptyFeedUser(), from: '2026-11-01', to: '2026-11-30' })
    expect(merged.contact_id).toBe('c1')
    expect(merged.from).toBe('2026-11-01')
    expect(merged.to).toBe('2026-11-30')
  })

  it('counts the user conditions', () => {
    expect(feedUserCount(emptyFeedUser())).toBe(0)
    expect(feedUserCount({ ...emptyFeedUser(), category: '', text: 'x', from: '2026-01-01' })).toBe(3)
  })
})
