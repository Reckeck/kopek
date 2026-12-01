import { describe, expect, it } from 'vitest'

import { cashbackRuleOf } from './rule-of'

const rule: CashbackRule = { percent: '3', excluded_categories: [], delay_days: 0 }
const node = (id: string, parent: string | null, own?: CashbackRule): StoreTreeNode =>
  ({
    store: { id, parent_id: parent, ...(own ? { cashback: own } : {}) } as Store,
    children: [],
  }) as unknown as StoreTreeNode

describe('which cashback rule applies to an account', () => {
  it('takes its own rule, else its wallet’s, else none', () => {
    const wallet = {
      ...node('bank', null, rule),
      children: [node('card', 'bank'), node('other', 'bank', { ...rule, percent: '5' })],
    }
    expect(cashbackRuleOf([wallet], 'card')).toEqual(rule)
    expect(cashbackRuleOf([wallet], 'other')?.percent).toBe('5')
    expect(cashbackRuleOf([node('cash', null)], 'cash')).toBeNull()
    expect(cashbackRuleOf(undefined, 'x')).toBeNull()
  })
})
