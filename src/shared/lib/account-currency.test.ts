import { describe, expect, it } from 'vitest'

import { accountCurrency } from './account-currency'

const currencyOf = (id: string) => ({ rub: 'RUB', thb: 'THB' })[id] ?? null

describe('account currency of a sum without an asset (Q130)', () => {
  it('takes the account it leaves first, then the one it comes to', () => {
    expect(accountCurrency(currencyOf, 'rub', 'thb')).toBe('rub')
    expect(accountCurrency(currencyOf, 'plain', 'thb')).toBe('thb')
    expect(accountCurrency(currencyOf, null, 'thb')).toBe('thb')
  })

  it('leaves the base currency when neither account has its own', () => {
    expect(accountCurrency(currencyOf, 'plain', null)).toBeNull()
    expect(accountCurrency(currencyOf, null, null)).toBeNull()
  })
})
