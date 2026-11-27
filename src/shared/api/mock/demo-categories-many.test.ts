import { describe, expect, it } from 'vitest'

import { mockCategories } from './ledger/seed'
import { applyManyCategories, manyCategoriesOn } from './demo-categories-many'
import { MANY_LIMITS, manyCategoryInputs } from './demo-categories-many-ops'

const preset = () => {
  const categories = structuredClone(mockCategories)
  applyManyCategories(categories)
  return categories
}

describe('the ?categories=many preset', () => {
  it('is off without the param and leaves the default tree as it is', () => {
    expect(manyCategoriesOn).toBe(false)
    expect(mockCategories.map((entry) => entry.key)).not.toContain('kids')
    const before = structuredClone(mockCategories)
    preset()
    expect(mockCategories).toEqual(before)
  })

  it('builds a valid tree: unique keys, parents exist and are top-level, groups follow the parent', () => {
    const categories = preset()
    const keys = categories.map((entry) => entry.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const entry of categories) {
      if (!entry.parent) continue
      const parent = categories.find((other) => other.key === entry.parent)
      expect(parent, entry.key).toBeDefined()
      expect(parent?.parent, `${entry.key} is deeper than one level`).toBeUndefined()
      expect(parent?.group).toBe(entry.group)
      expect(entry.key).not.toBe(entry.parent)
      expect(entry.group).not.toBe('service')
    }
    expect(categories.filter((entry) => entry.parent).length).toBeGreaterThan(100)
    expect(categories.filter((entry) => entry.archived).length).toBeGreaterThanOrEqual(3)
    for (const entry of categories.filter((one) => one.parent && !one.archived))
      expect(categories.find((one) => one.key === entry.parent)?.archived, entry.key).toBe(false)
  })

  it('is idempotent', () => {
    const once = preset()
    applyManyCategories(once)
    expect(once).toEqual(preset())
  })

  it('references only existing live-or-archived categories in operations and limits', () => {
    const categories = preset()
    const keys = new Set(categories.map((entry) => entry.key))
    const inputs = manyCategoryInputs('bank', new Date('2026-11-28T12:00:00'))
    expect(inputs.length).toBeGreaterThan(300)
    for (const input of inputs) {
      expect(input.common.categories.length).toBeGreaterThan(0)
      for (const key of input.common.categories) expect(keys.has(key), key).toBe(true)
      expect(new Date(input.common.timestamp ?? '').getTime()).toBeLessThanOrEqual(Date.parse('2026-11-28T12:00:00'))
      // A split stays inside one parent or spans whole categories: never a parent with its own child.
      const carried = input.common.categories
      for (const key of carried)
        expect(carried.includes(categories.find((entry) => entry.key === key)?.parent ?? '')).toBe(false)
    }
    for (const [target] of MANY_LIMITS)
      expect(typeof target === 'object' && keys.has((target as { category: string }).category)).toBe(true)
    const used = new Set(inputs.flatMap((input) => input.common.categories))
    const idle = categories.filter(
      (entry) => entry.parent && !entry.archived && !used.has(entry.key) && !['water', 'bread'].includes(entry.key),
    )
    expect(idle.map((entry) => entry.key)).toEqual([])
  })
})
