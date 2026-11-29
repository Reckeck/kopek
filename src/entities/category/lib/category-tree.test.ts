import { describe, expect, it } from 'vitest'

import { categoryForest, rulesByCategory, sectionOf, subtitleParts } from './category-tree'

const category = (key: string, group: CategoryGroup, extra: Partial<Category> = {}): Category => ({
  key,
  name: null,
  group,
  archived: false,
  essential: null,
  passive: null,
  ...extra,
})
const rule = (category: string, order: number): CategorizationRule => ({
  id: `r${order}`,
  pattern: 'x',
  category,
  active: true,
  order,
})

describe('category tree', () => {
  it('puts spending kinds in one card, income in the other and bookkeeping in none', () => {
    expect(['daily', 'fixed', 'savings'].map((group) => sectionOf(group as CategoryGroup))).toEqual([
      'spend',
      'spend',
      'spend',
    ])
    expect(sectionOf('income')).toBe('income')
    expect(sectionOf('service')).toBeNull()
  })

  it('counts rules per category', () => {
    expect(rulesByCategory([rule('taxi', 0), rule('taxi', 1), rule('cafe', 2)])).toEqual(
      new Map([
        ['taxi', 2],
        ['cafe', 1],
      ]),
    )
  })

  it('orders by kind, keeps the stored order within one and puts archived categories last', () => {
    const list = [
      category('cafe', 'daily', { archived: true }),
      category('salary', 'income'),
      category('rent', 'fixed'),
      category('fees', 'service'),
      category('groceries', 'daily'),
    ]
    const forest = categoryForest(list, [rule('rent', 0)], 'spend')
    expect(forest.map((node) => node.category.key)).toEqual(['groceries', 'rent', 'cafe'])
    expect(forest[1]).toMatchObject({ rules: 1, children: [] })
  })

  it('describes a row: what it is, then its counts', () => {
    const groceries = { category: category('groceries', 'daily'), rules: 3, children: [] }
    expect(subtitleParts(groceries)).toEqual([{ key: 'essential' }, { key: 'rules', count: 3 }])
    const dividends = { category: category('dividends', 'income', { archived: true }), rules: 0, children: [] }
    expect(subtitleParts(dividends)).toEqual([{ key: 'archived' }, { key: 'passive' }])
    const cafe = { category: category('cafe', 'daily', { essential: false }), rules: 0, children: [] }
    expect(subtitleParts(cafe)).toEqual([])
  })

  it('hangs subcategories under their parent, one level', () => {
    const forest = categoryForest(
      [
        category('water', 'daily', { parent: 'groceries' }),
        category('groceries', 'daily'),
        category('old', 'daily', { parent: 'groceries', archived: true }),
        category('bread', 'daily', { parent: 'groceries' }),
        category('orphan', 'daily', { parent: 'gone' }),
      ],
      [rule('water', 0)],
      'spend',
    )
    expect(forest.map((node) => node.category.key)).toEqual(['groceries', 'orphan'])
    expect(forest[0].children.map((node) => node.category.key)).toEqual(['water', 'bread', 'old'])
    expect(forest[0].children[0].rules).toBe(1)
    expect(subtitleParts(forest[0])).toContainEqual({ key: 'children', count: 3 })
  })
})
