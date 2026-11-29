import { describe, expect, it } from 'vitest'

import { dropAllowed } from './category-drop'

const category = (key: string, group: CategoryGroup, extra: Partial<Category> = {}): Category => ({
  key,
  name: null,
  group,
  archived: false,
  essential: null,
  passive: null,
  ...extra,
})
const groceries = category('groceries', 'daily')
const water = category('water', 'daily', { parent: 'groceries' })
const taxi = category('taxi', 'daily')
const rent = category('rent', 'fixed')
const salary = category('salary', 'income')
const list = [groceries, water, taxi, rent, salary]

describe('category drop', () => {
  it('puts a category inside a top-level one of its side', () => {
    expect(dropAllowed(list, taxi, groceries)).toBe(true)
    expect(dropAllowed(list, taxi, rent)).toBe(true)
    expect(dropAllowed(list, taxi, salary)).toBe(false)
  })
  it('refuses a second level, itself and its own place', () => {
    expect(dropAllowed(list, taxi, water)).toBe(false)
    expect(dropAllowed(list, groceries, taxi)).toBe(false)
    expect(dropAllowed(list, taxi, taxi)).toBe(false)
    expect(dropAllowed(list, water, groceries)).toBe(false)
  })
  it('lifts only a subcategory to the top level', () => {
    expect(dropAllowed(list, water, null)).toBe(true)
    expect(dropAllowed(list, taxi, null)).toBe(false)
  })
})
