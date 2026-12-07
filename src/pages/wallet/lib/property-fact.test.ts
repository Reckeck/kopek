import { describe, expect, it } from 'vitest'

import { propertyFactsOf, propertyFactValue } from './property-fact'

const WORDS = { squareMetres: 'м²', sotki: 'сот.', day: (day: number) => `${day}-го` }
const info = (patch: Partial<PropertyInfo>): PropertyInfo =>
  ({
    category: 'flat',
    address: '',
    area: null,
    purchased_at: null,
    purchase_price: null,
    currency: 'rub',
    ...patch,
  }) as PropertyInfo

describe('propertyFactsOf', () => {
  it('gives a home its address, area and pay day', () => {
    expect(propertyFactsOf(info({}))).toEqual(['address', 'area', 'payDay'])
  })
  it('gives a car its model, plate and КАСКО, and no ОСАГО', () => {
    expect(propertyFactsOf(info({ category: 'car' }))).toEqual(['model', 'plate', 'kasko'])
  })
  it('gives land the address and area, the rest nothing', () => {
    expect(propertyFactsOf(info({ category: 'land' }))).toEqual(['address', 'area'])
    expect(propertyFactsOf(info({ category: 'other' }))).toEqual([])
  })
})

describe('propertyFactValue', () => {
  it('words the area by the kind', () => {
    expect(propertyFactValue('area', info({ area: '54' }), WORDS)).toContain('м²')
    expect(propertyFactValue('area', info({ category: 'land', area: '6' }), WORDS)).toContain('сот.')
  })
  it('is empty for a fact that is not set', () => {
    expect(propertyFactValue('address', info({ address: '  ' }), WORDS)).toBe('')
    expect(propertyFactValue('payDay', info({}), WORDS)).toBe('')
    expect(propertyFactValue('model', info({ category: 'car' }), WORDS)).toBe('')
  })
  it('reads the pay day and the car model with its year', () => {
    expect(propertyFactValue('payDay', info({ utilities_pay_day: 5 }), WORDS)).toBe('5-го')
    const car = { model: 'Kia Rio', year: 2019 } as CarInfo
    expect(propertyFactValue('model', info({ category: 'car', car }), WORDS)).toBe('Kia Rio · 2019')
  })
})
