import { describe, expect, it } from 'vitest'

import fixture from './asset-key.fixture.json'
import { ASSET_KEY_CHAIN, assetKey, chainOfKey } from './asset-ref'

/** The table Rust's `asset_key_tests` reads too: both sides name a token on every network the same way. */
describe('assetKey agrees with the core', () => {
  it.each(fixture.tokens)('a token on $chain', (row) => {
    const chain = row.chain as Chain
    const asset: AssetRef = {
      symbol: row.symbol,
      name: row.symbol,
      coingecko_id: null,
      chain,
      contract: row.contract,
      quote: row.symbol,
    }
    expect(assetKey(asset)).toBe(row.key)
    expect(chainOfKey(row.key.split(':')[1])).toBe(chain)
    expect(chainOfKey(row.legacy.split(':')[1])).toBe(chain)
  })

  it('covers every network but fiat', () => {
    const chains = fixture.tokens.map((row) => row.chain).sort()
    expect(chains).toEqual(
      Object.keys(ASSET_KEY_CHAIN)
        .filter((chain) => chain !== 'fiat')
        .sort(),
    )
  })
})
