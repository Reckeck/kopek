import { describe, expect, it } from 'vitest'

import { childKeys, countedKeys, matchesCategory, rootKeys } from './category-count'

const TREE = [
  { key: 'groceries' },
  { key: 'water', parent: 'groceries' },
  { key: 'bread', parent: 'groceries' },
  { key: 'taxi' },
]

describe('category counting rule', () => {
  it('counts an operation in every carried category and its parent once', () => {
    expect(countedKeys(['water', 'bread'], TREE)).toEqual(['water', 'groceries', 'bread'])
    expect(countedKeys(['groceries', 'taxi'], TREE)).toEqual(['groceries', 'taxi'])
  })

  it('takes each root once', () => {
    expect(rootKeys(['water', 'bread', 'taxi'], TREE)).toEqual(['groceries', 'taxi'])
    expect(rootKeys([], TREE)).toEqual([''])
  })

  it('lists the subcategories', () => {
    expect(childKeys('groceries', TREE)).toEqual(['water', 'bread'])
  })

  it('filters by a category with its subcategories, or exactly', () => {
    expect(matchesCategory(['water'], 'groceries', false, TREE)).toBe(true)
    expect(matchesCategory(['water'], 'groceries', true, TREE)).toBe(false)
    expect(matchesCategory(['groceries'], 'groceries', true, TREE)).toBe(true)
    expect(matchesCategory(['water'], 'water', false, TREE)).toBe(true)
    expect(matchesCategory(['taxi'], 'groceries', false, TREE)).toBe(false)
    expect(matchesCategory([], '', false, TREE)).toBe(true)
    expect(matchesCategory(['taxi'], '', false, TREE)).toBe(false)
  })
})
