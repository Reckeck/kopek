import { describe, expect, it } from 'vitest'

import { transferCurrencyChoice } from './transfer-currency'

describe('transferCurrencyChoice', () => {
  it('offers what the cash holds and the card takes, the rest disabled with the side to blame', () => {
    const choice = transferCurrencyChoice({ kind: 'any', codes: ['rub', 'usd'] }, { kind: 'fixed', code: 'rub' })
    expect(choice.only).toEqual(['RUB', 'USD'])
    expect(choice.unavailable).toEqual({ USD: 'to' })
  })

  it('disables a currency the destination holds but the source does not', () => {
    const choice = transferCurrencyChoice({ kind: 'any', codes: ['RUB'] }, { kind: 'any', codes: ['THB'] })
    expect(choice.only).toEqual(['RUB', 'THB'])
    expect(choice.unavailable).toEqual({ THB: 'from' })
    expect(choice.preferred).toEqual(['THB'])
  })

  it('has one code between two cards of one currency', () => {
    const choice = transferCurrencyChoice({ kind: 'fixed', code: 'usd' }, { kind: 'fixed', code: 'USD' })
    expect(choice.only).toEqual(['USD'])
    expect(choice.unavailable).toEqual({})
  })

  it('opens the whole catalog from a person to cash, the cash currencies first', () => {
    const choice = transferCurrencyChoice({ kind: 'contact' }, { kind: 'any', codes: ['RUB', 'THB'] })
    expect(choice.only).toBeUndefined()
    expect(choice.preferred).toEqual(['RUB', 'THB'])
  })

  it('takes only the source currencies when it goes to a person', () => {
    const choice = transferCurrencyChoice({ kind: 'any', codes: ['RUB', 'THB'] }, { kind: 'contact' })
    expect(choice.only).toEqual(['RUB', 'THB'])
    expect(choice.unavailable).toEqual({})
  })
})
