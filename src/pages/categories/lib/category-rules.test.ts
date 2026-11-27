import { describe, expect, it } from 'vitest'

import { markOf, patternsByCategory, ruleChips, rulesOf, rulesValue } from './category-rules'

const rule = (id: string, pattern: string, category: string, order: number): CategorizationRule => ({
  id,
  pattern,
  category,
  active: true,
  order,
})

describe('category rules', () => {
  it('names a category’s rules by their count and the first text', () => {
    const rules = [rule('a', 'Святой источник', 'water', 0), rule('b', 'Аква', 'water', 1)]
    expect(rulesValue(rules, 'water')).toBe('2 · «Святой источник»')
    expect(rulesValue(rules, 'taxi')).toBe('')
  })

  it('lists a category’s rules in the order they run', () => {
    const rules = [rule('a', 'uber', 'taxi', 3), rule('b', 'аква', 'water', 1), rule('c', 'такси', 'taxi', 0)]
    expect(rulesOf(rules, 'taxi').map((entry) => entry.id)).toEqual(['c', 'a'])
    expect(patternsByCategory(rules).get('taxi')).toEqual(['такси', 'uber'])
  })

  it('shows the first texts as chips and counts the rest', () => {
    expect(ruleChips(['такси', 'uber', 'яндекс', 'bolt'])).toEqual({ shown: ['такси', 'uber'], more: 2 })
    expect(ruleChips(['такси'])).toEqual({ shown: ['такси'], more: 0 })
    expect(ruleChips(undefined)).toEqual({ shown: [], more: 0 })
  })

  it('marks a must-have spending and passive income', () => {
    const base = { name: null, archived: false, essential: null, passive: null }
    expect(markOf({ ...base, key: 'groceries', group: 'daily' })).toBe('essential')
    expect(markOf({ ...base, key: 'rent', group: 'fixed' })).toBe('essential')
    expect(markOf({ ...base, key: 'dividends', group: 'income' })).toBe('passive')
    expect(markOf({ ...base, key: 'cafe', group: 'daily' })).toBeNull()
  })
})
