import { describe, expect, it } from 'vitest'

import { accountCurrency, accountFacts, accountFactsSplit } from './account-facts'

const store = { kind: 'bank', purpose: 'everyday', archived: false, parent_id: null } as unknown as Store

describe('accountFacts', () => {
  it('an everyday top-level account counts everywhere', () => {
    expect(accountFacts(store)).toEqual({ leftToday: true, home: true, capital: true })
  })

  it('savings stay out of «Можно потратить», a sub-account off Home, a bonus programme out of all', () => {
    expect(accountFacts({ ...store, purpose: 'savings' }).leftToday).toBe(false)
    expect(accountFacts({ ...store, parent_id: 'p' }).home).toBe(false)
    expect(accountFacts({ ...store, kind: 'loyalty' } as Store)).toMatchObject({ home: false, capital: false })
  })
})

describe('accountCurrency', () => {
  const position = (symbol: string, value: string) =>
    ({ asset: { symbol }, value_base: value }) as unknown as StorePosition
  const overview = (positions: StorePosition[], binding: unknown = 'none') =>
    ({ store: { binding }, positions, subtree_positions: [], base_currency: 'usd' }) as unknown as StoreOverview

  it('takes the bound asset, else the largest position, else the base currency', () => {
    expect(accountCurrency(overview([position('USD', '10')], { asset: { symbol: 'RUB' } }))).toBe('RUB')
    expect(accountCurrency(overview([position('USD', '10'), position('RUB', '90')]))).toBe('RUB')
    expect(accountCurrency(overview([]))).toBe('usd')
  })

  it('a property reads in the currency it is valued in, never in its own thing (FLAT, CAR)', () => {
    const flat = { asset: { symbol: 'FLAT', chain: null }, value_base: '9000000' } as unknown as StorePosition
    const property = (currency: string) =>
      ({
        store: { kind: 'property', binding: 'any', property: { currency } },
        positions: [flat],
        subtree_positions: [flat],
        base_currency: 'usd',
      }) as unknown as StoreOverview
    expect(accountCurrency(property('rub'))).toBe('RUB')
    expect(accountCurrency(property(''))).toBe('usd')
  })

  it('takes the currency the account is kept in (Q72) while it holds nothing', () => {
    const kept = (positions: StorePosition[]) =>
      ({ ...overview(positions), store: { binding: 'any', currency: 'thb' } }) as unknown as StoreOverview
    expect(accountCurrency(kept([]))).toBe('THB')
    expect(accountCurrency(kept([position('RUB', '90')]))).toBe('RUB')
  })
})

describe('accountFactsSplit', () => {
  it('splits the facts into counted and left out, in the card order', () => {
    expect(accountFactsSplit({ leftToday: false, home: true, capital: true })).toEqual({
      counted: ['home', 'capital'],
      left: ['leftToday'],
    })
    expect(accountFactsSplit({ leftToday: false, home: false, capital: false })).toEqual({
      counted: [],
      left: ['leftToday', 'home', 'capital'],
    })
  })
})
