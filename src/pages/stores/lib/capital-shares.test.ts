import { describe, expect, it } from 'vitest'

import { cryptoAssets, isStablecoin } from './capital-shares'

const asset = (symbol: string, chain: Chain = 'ethereum') =>
  ({ symbol, name: symbol, coingecko_id: symbol.toLowerCase(), chain, contract: null, quote: symbol }) as AssetRef
const root = (name: string, balances: [AssetRef, number, number][]) =>
  ({
    store: { id: name, name },
    balances: balances.map(([coin, quantity, value]) => ({
      asset: coin,
      quantity: String(quantity),
      value_base: String(value),
    })),
  }) as unknown as StoreTreeNode

describe('cryptoAssets', () => {
  it('sums a coin across accounts and names the account that holds most of it', () => {
    const items = cryptoAssets([
      root('Bybit', [
        [asset('BTC'), 0.01, 100],
        [asset('USDT'), 500, 500],
      ]),
      root('Ledger', [
        [asset('BTC'), 0.02, 200],
        [asset('USD', 'fiat'), 10, 10],
      ]),
    ])
    expect(items.map((item) => [item.asset.symbol, item.quantity, item.value, item.place])).toEqual([
      ['USDT', 500, 500, 'Bybit'],
      ['BTC', 0.03, 300, 'Ledger'],
    ])
  })
})

describe('isStablecoin', () => {
  it('knows the dollar coins', () => {
    expect(isStablecoin({ symbol: 'usdt' })).toBe(true)
    expect(isStablecoin({ symbol: 'BTC' })).toBe(false)
  })
})
