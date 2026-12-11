import { describe, expect, it } from 'vitest'

import { foreignSpendOf, proposeCharge } from './foreign-charge'

const fiat = { chain: 'fiat', symbol: 'EUR' } as const
const usdt = { chain: 'ethereum', symbol: 'USDT' } as const
const btc = { chain: 'bitcoin', symbol: 'BTC' } as const

describe('proposeCharge', () => {
  it('divides the price by the market rate and adds the fee', () => {
    expect(proposeCharge('1200', '33.3', '0', usdt)).toBe('36.04')
    expect(proposeCharge('1200', '33.3', '2.1', usdt)).toBe('36.79')
  })

  it('is cents for a fiat and a stablecoin, six significant digits for another asset', () => {
    expect(proposeCharge('100', '3', null, fiat)).toBe('33.33')
    expect(proposeCharge('1200', '34.9798', '2.1', usdt)).toBe('35.03')
    expect(proposeCharge('100000', '3000000', null, btc)).toBe('0.0333333')
  })

  it('has no proposal without a rate or a price', () => {
    expect(proposeCharge('1200', null, '2', usdt)).toBeNull()
    expect(proposeCharge('', '33.3', '2', usdt)).toBeNull()
    expect(proposeCharge('0', '33.3', '2', usdt)).toBeNull()
  })
})

describe('foreignSpendOf', () => {
  const store = (id: string, parent: string | null, foreign?: ForeignSpend) =>
    ({
      store: { id, parent_id: parent, ...(foreign ? { foreign_spend: foreign } : {}) },
      children: [],
    }) as unknown as StoreTreeNode

  it('reads the account own setting, else the parent one', () => {
    const card = store('card', 'bank')
    const bank = { ...store('bank', null, { currency: 'thb', fee_percent: '1.5' }), children: [card] }
    expect(foreignSpendOf([bank], 'card')?.currency).toBe('thb')
    expect(foreignSpendOf([bank], 'bank')?.fee_percent).toBe('1.5')
    expect(foreignSpendOf([store('plain', null)], 'plain')).toBeNull()
  })
})
