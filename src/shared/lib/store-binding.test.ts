import { describe, expect, it } from 'vitest'

import { fiatRef } from './asset-ref'
import { boundCurrency, assetCodes } from './store-binding'

const pocket = (code: string) => ({ binding: { asset: fiatRef(code) } }) as Pick<Store, 'binding'>

describe('store binding', () => {
  it('reads the fiat a sub-account is bound to', () => {
    expect(boundCurrency(pocket('usd'))).toBe('USD')
    expect(boundCurrency({ binding: 'any' })).toBeNull()
    expect(boundCurrency({ binding: { market: 'spot' } })).toBeNull()
    expect(boundCurrency({ binding: { asset: { ...fiatRef('BTC'), chain: 'bitcoin' } } })).toBeNull()
  })

  it('lists the tickers once each', () => {
    expect(assetCodes([fiatRef('RUB'), fiatRef('usd'), fiatRef('RUB')])).toEqual(['RUB', 'USD'])
  })
})
