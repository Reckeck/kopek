import { describe, expect, it } from 'vitest'

import { canMove, parentCandidates, pathOf } from './category-parent'

const category = (key: string, group: CategoryGroup, extra: Partial<Category> = {}): Category => ({
  key,
  name: key,
  group,
  archived: false,
  essential: null,
  passive: null,
  ...extra,
})
const list = [
  category('groceries', 'daily'),
  category('water', 'daily', { parent: 'groceries' }),
  category('rent', 'fixed'),
  category('taxi', 'daily'),
  category('cafe', 'daily'),
  category('salary', 'income'),
  category('old', 'daily', { archived: true }),
  category('fee', 'service'),
]

describe('category parent', () => {
  it('offers live top-level categories of the same side, never itself', () => {
    expect(parentCandidates(list, list[3], 'daily').map((entry) => entry.key)).toEqual(['groceries', 'cafe', 'rent'])
    expect(parentCandidates(list, null, 'income').map((entry) => entry.key)).toEqual(['salary'])
  })
  it('offers nothing to a category that has subcategories (one level)', () => {
    expect(parentCandidates(list, list[0], 'daily')).toEqual([])
    expect(canMove(list, list[0])).toBe(false)
    expect(canMove(list, list[1])).toBe(true)
    expect(canMove(list, list[7])).toBe(false)
  })
  it('names the new path', () => {
    expect(pathOf(list[0], list[3], (key) => key)).toBe('groceries › taxi')
  })
})
