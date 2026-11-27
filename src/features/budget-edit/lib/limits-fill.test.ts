import { describe, expect, it } from 'vitest'

import { limitsFill } from './limits-fill'

const budget = (id: string, target: BudgetTarget, limit: string, period: BudgetPeriod = 'month'): Budget => ({
  id,
  active: true,
  target,
  period,
  limit,
  currency: 'rub',
  warn: true,
})
const histories = new Map([
  ['cafe', { average: 9380, lastMonth: 9200, thisMonth: 9800 }],
  ['taxi', { average: 0, lastMonth: 0, thisMonth: 100 }],
  ['food', { average: 30000, lastMonth: 31000, thisMonth: 1 }],
])

describe('limitsFill', () => {
  it('sets each monthly category limit from its history', () => {
    const budgets = [budget('a', { category: 'cafe' }, '8000'), budget('b', { category: 'food' }, '29000')]
    expect(limitsFill(budgets, histories, 'average').map((fill) => [fill.budget.id, fill.limit])).toEqual([
      ['a', '9400'],
      ['b', '30000'],
    ])
    expect(limitsFill(budgets, histories, 'last').map((fill) => fill.limit)).toEqual(['9200', '31000'])
  })

  it('leaves the total, weekly limits, categories without history and limits already there', () => {
    const budgets = [
      budget('total', 'total', '100000'),
      budget('week', { category: 'cafe' }, '2000', 'week'),
      budget('none', { category: 'taxi' }, '500'),
      budget('same', { category: 'food' }, '30000'),
      budget('missing', { category: 'pets' }, '500'),
    ]
    expect(limitsFill(budgets, histories, 'average')).toEqual([])
  })
})
