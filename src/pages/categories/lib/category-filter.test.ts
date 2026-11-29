import { describe, expect, it } from 'vitest'

import type { CategoryNode } from '@/entities/category'

import { archivedRoots, filterForest, liveRoots } from './category-filter'

const category = (key: string, name: string, extra: Partial<Category> = {}) =>
  ({ key, name, group: 'daily', archived: false, ...extra }) as Category
const node = (
  key: string,
  name: string,
  children: CategoryNode[] = [],
  extra: Partial<Category> = {},
): CategoryNode => ({
  category: category(key, name, extra),
  rules: 0,
  children,
})
const labelOf = (entry: Category) => entry.name ?? ''

const forest = [
  node('food', 'Food', [node('milk', 'Milk'), node('bread', 'Bread')]),
  node('home', 'Home', [node('rent', 'Rent')]),
  node('old', 'Old fun', [node('toys', 'Toys')], { archived: true }),
]

describe('filterForest', () => {
  it('keeps everything for an empty text', () => {
    expect(filterForest(forest, '  ', labelOf)).toEqual({ nodes: forest, open: [] })
  })

  it('keeps a parent with all its children when the parent itself matches', () => {
    const result = filterForest(forest, 'FOO', labelOf)
    expect(result.nodes.map((entry) => entry.category.key)).toEqual(['food'])
    expect(result.nodes[0].children).toHaveLength(2)
    expect(result.open).toEqual([])
  })

  it('keeps a parent with only the matching subcategories and opens it', () => {
    const result = filterForest(forest, 'milk', labelOf)
    expect(result.nodes.map((entry) => entry.category.key)).toEqual(['food'])
    expect(result.nodes[0].children.map((child) => child.category.key)).toEqual(['milk'])
    expect(result.open).toEqual(['food'])
  })

  it('drops what does not match and finds archived ones too', () => {
    expect(filterForest(forest, 'zzz', labelOf).nodes).toEqual([])
    expect(filterForest(forest, 'toy', labelOf).nodes.map((entry) => entry.category.key)).toEqual(['old'])
  })
})

describe('archive split', () => {
  it('separates archived roots from live ones', () => {
    expect(archivedRoots(forest).map((entry) => entry.category.key)).toEqual(['old'])
    expect(liveRoots(forest).map((entry) => entry.category.key)).toEqual(['food', 'home'])
  })
})
