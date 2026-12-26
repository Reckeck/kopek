import { describe, expect, it } from 'vitest'

import { matchingBudgets, overrunOf, walletLeft, withParents } from './overrun'

function status(target: BudgetTarget, remaining = '300', currency = 'rub', active = true): BudgetStatus {
  return {
    budget: { id: 'b', active, target, period: 'month', limit: '1000', currency, warn: true },
    spent: '0',
    remaining,
    used: '0',
    period_start: '',
    period_end: '',
    not_valued: false,
  } as BudgetStatus
}
const store = { store: { store_ids: ['s1'] } } as unknown as BudgetTarget

describe('matchingBudgets', () => {
  it('takes the total, the category and the store budget of the wallet', () => {
    const list = [status('total'), status({ category: 'food' }), status(store), status({ category: 'taxi' })]
    expect(matchingBudgets(list, ['food'], 's1')).toHaveLength(3)
    expect(matchingBudgets(list, ['food'], 's2')).toHaveLength(2)
  })
  it('takes the limit of any chosen category or of its parent', () => {
    const list = [status({ category: 'food' }), status({ category: 'taxi' }), status({ category: 'cafe' })]
    const keys = withParents(['water', 'tea'], [{ key: 'water', parent: 'food' }, { key: 'tea' }])
    expect(keys).toEqual(['water', 'tea', 'food'])
    expect(matchingBudgets(list, keys, 's1').map(({ budget }) => budget.target)).toEqual([{ category: 'food' }])
  })
  it('ignores an inactive budget', () => {
    expect(matchingBudgets([status('total', '1', 'rub', false)], ['food'], 's1')).toEqual([])
  })
})

describe('overrunOf', () => {
  it('says how far over the limit the converted expense goes', () => {
    expect(overrunOf(status('total'), '500')).toEqual({ id: 'b', over: '200', currency: 'rub', category: null })
  })
  it('names the category of a category limit', () => {
    expect(overrunOf(status({ category: 'cafe' }), '500')?.category).toBe('cafe')
  })
  it('is quiet while the expense fits, without a rate, or without an amount', () => {
    expect(overrunOf(status('total'), '300')).toBeNull()
    expect(overrunOf(status('total'), null)).toBeNull()
    expect(overrunOf(status('total'), '0')).toBeNull()
  })
})

describe('walletLeft', () => {
  const balances = [{ asset: { symbol: 'RUB' }, quantity: '52000' }]
  it('takes the expense off the balance of its asset', () => {
    expect(walletLeft(balances, 'RUB', '2400')).toBe('49600')
  })
  it('is unknown for another asset or without an amount', () => {
    expect(walletLeft(balances, 'USD', '10')).toBeNull()
    expect(walletLeft(balances, 'RUB', '')).toBeNull()
  })
})

describe('walletLeft in one currency', () => {
  it('reads only the balance of the currency the amount is in', () => {
    const balances = [
      { asset: { symbol: 'RUB' }, quantity: '50000' },
      { asset: { symbol: 'USD' }, quantity: '300' },
    ]
    expect(walletLeft(balances, 'USD', '100')).toBe('200')
    expect(walletLeft(balances, 'THB', '100')).toBeNull()
  })
})
