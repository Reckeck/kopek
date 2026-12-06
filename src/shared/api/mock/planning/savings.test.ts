import { describe, expect, it } from 'vitest'

import { checkRule, goalParts, splitPutAside } from './savings'

const share = (pot: string, value: string): PotShare => ({ pot, share: value, fixed: null })
const fixed = (pot: string, value: string): PotShare => ({ pot, share: null, fixed: value })

describe('the put-aside rule of the mock, as the core splits it', () => {
  it('gives the fixed sums first, then the shares of the whole', () => {
    const split = splitPutAside(
      { pots: [share('fund', '50'), fixed('goal:trip', '300'), share('envelope:tax', '20')] },
      1000,
    )
    expect([...split]).toEqual([
      ['fund', 500],
      ['goal:trip', 300],
      ['envelope:tax', 200],
    ])
  })

  it('never gives a line more than is left', () => {
    const split = splitPutAside({ pots: [fixed('goal:trip', '800'), share('fund', '50')] }, 1000)
    expect(split.get('fund')).toBe(200)
  })

  it('refuses shares above 100 % and a pot listed twice', () => {
    expect(checkRule({ pots: [share('fund', '50'), fixed('goal:a', '10')] })).toBeNull()
    expect(checkRule({ pots: [share('fund', '60'), share('goal:a', '50')] })).toMatch(/above 100/)
    expect(checkRule({ pots: [share('fund', '10'), share('fund', '10')] })).toMatch(/twice/)
    expect(checkRule({ pots: [{ pot: 'goal:a', share: '10', fixed: '10' }] })).toMatch(/either/)
  })
})

describe('a goal by currency', () => {
  const goal = { id: 'none', currency: 'USD', target_amount: '1000', parts: [] } as unknown as Goal

  it('reads a goal of one target and no envelope as its share of its accounts', () => {
    expect(goalParts(goal, 250)).toEqual([{ currency: 'usd', saved: '250', target: '1000', pct: '25', places: [] }])
  })

  it('reads a goal of two currencies as two parts, empty until something is put in', () => {
    const parts = goalParts(
      {
        ...goal,
        parts: [
          { currency: 'usd', target_amount: '2000' },
          { currency: 'thb', target_amount: '50000' },
        ],
      },
      0,
    )
    expect(parts.map((item) => [item.currency, item.saved, item.target])).toEqual([
      ['usd', '0', '2000'],
      ['thb', '0', '50000'],
    ])
  })
})
