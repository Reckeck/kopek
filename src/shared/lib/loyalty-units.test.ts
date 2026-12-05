import { beforeEach, describe, expect, it } from 'vitest'

import { applyLocale } from './locale'
import { formatMoney } from './format'
import { loyaltyUnitOf, registerLoyaltyPrograms } from './loyalty-units'

const NBSP = ' '

describe('loyalty amounts', () => {
  beforeEach(async () => {
    await applyLocale('ru')
    registerLoyaltyPrograms([
      { symbol: 'ТИНЬКОФФ', unit: 'points' },
      { symbol: 'AEROFLOT', unit: 'miles' },
      { symbol: 'BYBIT', unit: 'coupons' },
    ])
  })

  it('reads points as bonuses in the right plural form', () => {
    const read = (value: number) => formatMoney(value, { currency: 'тинькофф' })
    expect(read(1)).toBe(`1${NBSP}бонус`)
    expect(read(3)).toBe(`3${NBSP}бонуса`)
    expect(read(1240)).toBe(`1${NBSP}240${NBSP}бонусов`)
    expect(read(21)).toBe(`21${NBSP}бонус`)
    expect(read(11)).toBe(`11${NBSP}бонусов`)
  })

  it('uses the programme own unit and never the ticker', () => {
    expect(formatMoney(300, { currency: 'aeroflot' })).toBe(`300${NBSP}миль`)
    expect(formatMoney(2, { currency: 'bybit' })).toBe(`2${NBSP}купона`)
    expect(formatMoney(1240, { currency: 'ТИНЬКОФФ' })).not.toMatch(/ТИНЬКОФФ/i)
  })

  it('keeps the sign and fractions', () => {
    expect(formatMoney(-15, { currency: 'тинькофф', signed: true })).toBe(`−15${NBSP}бонусов`)
    expect(formatMoney(2.5, { currency: 'тинькофф' })).toBe(`2,5${NBSP}бонуса`)
  })

  it('speaks English', async () => {
    await applyLocale('en')
    expect(formatMoney(1, { currency: 'тинькофф' })).toBe(`1${NBSP}bonus`)
    expect(formatMoney(1240, { currency: 'тинькофф' })).toBe(`1,240${NBSP}bonuses`)
  })

  it('leaves ordinary currencies alone', async () => {
    await applyLocale('ru')
    expect(loyaltyUnitOf('usd')).toBeUndefined()
    expect(formatMoney(5, { currency: 'usd' })).toBe(`5,00${NBSP}$`)
  })
})
