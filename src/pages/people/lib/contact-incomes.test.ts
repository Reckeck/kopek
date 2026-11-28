import { describe, expect, it } from 'vitest'

import { contactIncomes } from './contact-incomes'

const topup = (amount: string, symbol: string) => ({ topup: { amount, asset: { symbol } } }) as unknown as Transaction

// Q76: «Доходы от ООО Ромашка» on the employer's page — how many incomes came from it and their sum.
describe('contact incomes', () => {
  it('counts the incomes and sums them in their one currency', () => {
    expect(contactIncomes([topup('90000', 'RUB'), topup('45000.5', 'RUB')], 2)).toEqual({
      count: 2,
      amount: '135000.5',
      currency: 'RUB',
    })
  })

  it('leaves the sum out when the incomes come in several currencies, and counts all of them', () => {
    expect(contactIncomes([topup('1', 'RUB'), topup('2', 'USD')], 7)).toEqual({
      count: 7,
      amount: null,
      currency: null,
    })
  })

  it('says nothing came without incomes', () => {
    expect(contactIncomes([], 0)).toEqual({ count: 0, amount: null, currency: null })
  })
})
