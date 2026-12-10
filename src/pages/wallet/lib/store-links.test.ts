import { describe, expect, it } from 'vitest'

import { groupStoreLinks } from './store-links'

const link = (kind: StoreLink['kind'], id: string): StoreLink => ({ kind, id, title: id, count: 1 })

describe('groupStoreLinks', () => {
  it('collects the rows of one kind into one group in the order they came', () => {
    const groups = groupStoreLinks([link('operation', 'a'), link('operation', 'b'), link('account', 'c')])
    expect(groups.map((group) => [group.kind, group.rows.length])).toEqual([
      ['operation', 2],
      ['account', 1],
    ])
  })

  it('has no group for no links', () => {
    expect(groupStoreLinks([])).toEqual([])
  })
})
