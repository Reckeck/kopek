import { describe, expect, it } from 'vitest'

import { goalAfter, topUpCurrencies, accountsHolding } from './goal-money-way'

describe('goalAfter', () => {
  it('adds what is put aside and takes off what is given back', () => {
    expect(goalAfter('put', '12000', 5000)).toBe(17000)
    expect(goalAfter('take', '12000', 5000)).toBe(7000)
  })

  it('never goes under zero when more is given back than the goal holds', () => {
    expect(goalAfter('take', '3000', 5000)).toBe(0)
  })

  it('says nothing without a typed sum or a known saved amount', () => {
    expect(goalAfter('put', '12000', 0)).toBeNull()
    expect(goalAfter('take', null, 5000)).toBeNull()
  })
})

describe('topUpCurrencies', () => {
  it("offers the goal's own currency when it has one target", () => {
    expect(topUpCurrencies({ currency: 'USD', parts: [] })).toEqual(['usd'])
  })

  it('offers every currency a goal of several targets saves in, once', () => {
    const parts = [
      { currency: 'usd', target_amount: '2000' },
      { currency: 'THB', target_amount: '50000' },
    ]
    expect(
      topUpCurrencies({ currency: 'usd', parts }, [
        { currency: 'thb', target: '50000' },
        { currency: 'eur', target: null },
      ]),
    ).toEqual(['usd', 'thb'])
  })
})

describe('accountsHolding', () => {
  const node = (id: string, ...symbols: string[]) => ({
    store: { id } as Store,
    balances: symbols.map((symbol) => ({ asset: { symbol } as AssetRef, quantity: '1', value_base: '1' })),
  })

  it('offers only the accounts that hold the currency', () => {
    const nodes = [node('card', 'RUB'), node('trip', 'USD', 'THB'), node('cash', 'usd')]
    expect(accountsHolding(nodes, 'usd').map((entry) => entry.store.id)).toEqual(['trip', 'cash'])
    expect(accountsHolding(nodes, 'THB').map((entry) => entry.store.id)).toEqual(['trip'])
    expect(accountsHolding(nodes, 'eur')).toEqual([])
  })
})
