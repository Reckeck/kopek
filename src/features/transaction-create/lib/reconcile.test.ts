import { describe, expect, it } from 'vitest'

import { reconcileCurrencies, reconcileCurrency, reconcileDiff, reconcileInput, reconcileLine } from './reconcile'

const rub: AssetRef = { symbol: 'RUB', name: 'Ruble', coingecko_id: null, chain: null, contract: null } as AssetRef
const line = { asset: rub, before: '52000', after: '52000', price: null } as unknown as AdjustmentLine

describe('reconcile', () => {
  it('the difference is actual minus the ledger', () => {
    expect(reconcileDiff('52000', '51650')).toBe('-350')
    expect(reconcileDiff('52000', '')).toBeNull()
  })

  it('less money is a payment of the difference, more is a top-up', () => {
    expect(reconcileInput('record', 'acc', line, '51650')).toMatchObject({
      type: 'payment',
      amount: '350',
      store_id: 'acc',
      common: { categories: ['other'] },
    })
    expect(reconcileInput('record', 'acc', line, '52500')).toMatchObject({
      type: 'topup',
      amount: '500',
      common: { categories: ['income_other'] },
    })
  })

  it('a correction sets the actual balance; no difference writes nothing', () => {
    expect(reconcileInput('adjust', 'acc', line, '51650')).toMatchObject({
      type: 'adjustment',
      lines: [{ asset: { symbol: 'RUB' }, actual: '51650' }],
    })
    expect(reconcileInput('adjust', 'acc', line, '52000')).toBeNull()
  })

  it('picks the line in the currency, else the first', () => {
    const usd = { ...line, asset: { ...rub, symbol: 'USD' } } as AdjustmentLine
    expect(reconcileLine([usd, line], 'rub')).toBe(line)
    expect(reconcileLine([usd], 'rub')).toBe(usd)
    expect(reconcileLine([], 'rub')).toMatchObject({ asset: { symbol: 'RUB', chain: 'fiat' }, before: '0' })
    expect(reconcileLine([], 'btc')).toMatchObject({ asset: { symbol: 'BTC', chain: null }, before: '0' })
  })
})

describe('reconcileCurrencies (Q98)', () => {
  const held = (symbol: string, before: string) => ({ asset: { symbol }, before }) as unknown as AdjustmentLine

  it('lists the account currency first, then the others it holds, once each', () => {
    expect(reconcileCurrencies([held('THB', '12500'), held('RUB', '300')], 'rub')).toEqual(['rub', 'thb'])
  })

  it('offers only the own currency on an empty account', () => {
    expect(reconcileCurrencies([], 'RUB')).toEqual(['rub'])
  })

  it('leaves out an own currency the account does not hold, and checks what it holds', () => {
    const offered = reconcileCurrencies([held('RUB', '5000'), held('THB', '12500')], 'usd')
    expect(offered).toEqual(['rub', 'thb'])
    expect(reconcileCurrency(offered, 'usd')).toBe('rub')
    expect(reconcileCurrency(offered, 'THB')).toBe('thb')
  })
})
