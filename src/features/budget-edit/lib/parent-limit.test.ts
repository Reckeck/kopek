import { describe, expect, it } from 'vitest'

import { parentLimit } from './parent-limit'

const TREE = [{ key: 'groceries' }, { key: 'water', parent: 'groceries' }, { key: 'bread', parent: 'groceries' }]
const budget = (id: string, category: string, limit: string): Budget => ({
  id,
  active: true,
  target: { category },
  period: 'month',
  limit,
  currency: 'rub',
  warn: true,
})

describe('parentLimit', () => {
  const budgets = [budget('p', 'groceries', '29000'), budget('w', 'water', '2000'), budget('b', 'bread', '1000')]

  it('names the parent limit and what is left to the rest', () => {
    const info = parentLimit(budgets, TREE, 'water', 'month', 2500, 'w')
    expect(info?.limit).toBe(29000)
    expect(info?.children).toEqual([
      { key: 'water', limit: 2500 },
      { key: 'bread', limit: 1000 },
    ])
    expect(info?.rest).toBe(25500)
  })

  it('is null for a top-level category or a parent without a limit', () => {
    expect(parentLimit(budgets, TREE, 'groceries', 'month', 100)).toBeNull()
    expect(parentLimit([budget('w', 'water', '2000')], TREE, 'water', 'month', 100)).toBeNull()
  })
})
