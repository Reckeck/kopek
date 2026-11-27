import { describe, expect, it } from 'vitest'

import { markOf, rulesValue, tabOf } from './categories-tab'

describe('categories tab', () => {
  it('opens the rules only when the address asks for them', () => {
    expect(tabOf('rules')).toBe('rules')
    expect(tabOf(undefined)).toBe('categories')
    expect(tabOf('other')).toBe('categories')
  })

  it('names a category’s rules by their count and the first text', () => {
    const rules: CategorizationRule[] = [
      { id: 'a', pattern: 'Святой источник', category: 'water', active: true, order: 0 },
      { id: 'b', pattern: 'Аква', category: 'water', active: true, order: 1 },
    ]
    expect(rulesValue(rules, 'water')).toBe('2 · «Святой источник»')
    expect(rulesValue(rules, 'taxi')).toBe('')
  })

  it('marks a must-have spending and passive income', () => {
    const base = { name: null, archived: false, essential: null, passive: null }
    expect(markOf({ ...base, key: 'groceries', group: 'daily' })).toBe('essential')
    expect(markOf({ ...base, key: 'rent', group: 'fixed' })).toBe('essential')
    expect(markOf({ ...base, key: 'dividends', group: 'income' })).toBe('passive')
    expect(markOf({ ...base, key: 'cafe', group: 'daily' })).toBeNull()
  })
})
