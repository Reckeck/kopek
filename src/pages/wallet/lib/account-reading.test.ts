import { describe, expect, it } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'
import type { TxLegView } from '@/shared/lib/transactions'

import { accountReading, propertyReading, readingEquivalent, readingLegValue, readingValue } from './account-reading'

const position = (asset: AssetRef, quantity: string, valueBase: string, priceBase: string) =>
  ({ asset, quantity, value_base: valueBase, price_base: priceBase }) as unknown as StorePosition
const overview = (positions: StorePosition[], store: Partial<Store> = {}, subtreeBase = '0') =>
  ({
    store: { binding: 'any', ...store },
    positions,
    subtree_positions: positions,
    subtree_base: subtreeBase,
    base_currency: 'RUB',
  }) as unknown as StoreOverview
const THB = fiatRef('THB')

describe('accountReading', () => {
  it('reads an empty account made in baht in baht, at zero (Q72)', () => {
    expect(accountReading(overview([], { currency: 'THB' }))).toMatchObject({
      currency: 'THB',
      amount: '0',
      native: true,
      rate: 0,
    })
  })

  it('reads an account holding one foreign currency in it, with the core’s own rate for the base line', () => {
    const reading = accountReading(overview([position(THB, '5000', '12300', '2.46')], {}, '12300'))
    expect(reading).toMatchObject({ currency: 'THB', amount: '5000', native: true, rate: 2.46, base: '12300' })
  })

  it('keeps the base currency for several currencies, a coin and an account in the base currency', () => {
    const mixed = [position(THB, '5000', '12300', '2.46'), position(fiatRef('USD'), '10', '900', '90')]
    expect(accountReading(overview(mixed, {}, '13200'))).toMatchObject({
      currency: 'RUB',
      amount: '13200',
      native: false,
    })
    const coin = { ...fiatRef('BTC'), chain: 'bitcoin' } as unknown as AssetRef
    expect(accountReading(overview([position(coin, '1', '9000000', '9000000')], {}, '9000000')).native).toBe(false)
    expect(accountReading(overview([position(fiatRef('rub'), '10', '10', '1')], {}, '10'))).toMatchObject({
      currency: 'RUB',
      native: false,
    })
    expect(accountReading(overview([], {}))).toMatchObject({ currency: 'RUB', amount: '0', native: false })
  })

  it('an emptied position does not count as a currency held', () => {
    const positions = [position(fiatRef('USD'), '0', '0', '90'), position(THB, '100', '246', '2.46')]
    expect(accountReading(overview(positions, {}, '246'))).toMatchObject({ currency: 'THB', amount: '100' })
  })
})

describe('readingValue and readingLegValue', () => {
  const reading = accountReading(overview([position(THB, '5000', '12300', '2.46')], {}, '12300'))
  const base = accountReading(overview([], {}))

  it('turns a base sum back into the account currency at the core’s rate; the base reading keeps it', () => {
    expect(readingValue(246, reading)).toBeCloseTo(100)
    expect(readingValue(246, base)).toBe(246)
  })

  it('takes a leg in the account currency at its own amount, any other leg through the base', () => {
    const leg = (asset: AssetRef, amount: string, priceUsd: string | null) =>
      ({ asset, amount, price_usd: priceUsd }) as unknown as TxLegView
    expect(readingLegValue(leg(THB, '-300', '0.03'), 82, reading)).toBe(-300)
    expect(readingLegValue(leg(fiatRef('USD'), '1', '1'), 90, reading)).toBeCloseTo(90 / 2.46)
    expect(readingLegValue(leg(THB, '300', '0.03'), 82, base)).toBeCloseTo(300 * 0.03 * 82)
  })
})

describe('readingEquivalent', () => {
  it('names the base sum under a foreign-currency figure, not under a base one or an empty account', () => {
    const baht = accountReading(overview([position(THB, '5000', '12300', '2.46')], {}, '12300'))
    expect(readingEquivalent(baht)).toEqual({ amount: '12300', currency: 'RUB' })
    expect(readingEquivalent(accountReading(overview([], { currency: 'THB' })))).toBeNull()
    expect(readingEquivalent(accountReading(overview([], {})))).toBeNull()
  })
})

describe('propertyReading', () => {
  const view = (children: unknown[] = []) =>
    ({ children, subtree_base: '100000', base_currency: 'USD' }) as unknown as StoreOverview
  const value = (currency: string, unitPrice: string | null) => ({ quantity: '1', currency, unit_price: unitPrice })

  it('reads a flat valued in roubles in roubles, the base sum under it', () => {
    expect(propertyReading([value('rub', '9000000')], view())).toMatchObject({
      currency: 'RUB',
      amount: '9000000',
      native: true,
      base: '100000',
    })
  })

  it('keeps the base reading for an unpriced thing, mixed currencies, sub-accounts or the base currency', () => {
    expect(propertyReading([value('RUB', null)], view())).toBeNull()
    expect(propertyReading([value('RUB', '1'), value('EUR', '1')], view())).toBeNull()
    expect(propertyReading([value('RUB', '1')], view([{}]))).toBeNull()
    expect(propertyReading([], view())).toBeNull()
    expect(propertyReading([value('usd', '100000')], view())).toMatchObject({ currency: 'USD', native: false })
  })
})
