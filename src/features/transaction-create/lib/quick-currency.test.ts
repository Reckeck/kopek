import { describe, expect, it } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'

import {
  admitsCurrency,
  boundAsset,
  currencyChips,
  heldCurrencies,
  picksCurrency,
  walletOwnAsset,
} from './quick-currency'

const thb = fiatRef('THB')
const position = (code: string, quantity: string, valueBase: string) => ({
  asset: fiatRef(code),
  quantity,
  value_base: valueBase,
})
const overview = (
  store: Pick<Store, 'kind' | 'binding' | 'currency'>,
  positions: ReturnType<typeof position>[] = [],
) => ({
  store: store as Store,
  positions: positions as StorePosition[],
})

describe('picksCurrency', () => {
  it('lets an unbound bank or cash wallet take any fiat', () => {
    expect(picksCurrency({ kind: 'bank', binding: 'any' })).toBe(true)
    expect(picksCurrency({ kind: 'cash', binding: 'any' })).toBe(true)
  })

  it('keeps a bound card or pocket on its own currency', () => {
    expect(picksCurrency({ kind: 'bank', binding: { asset: thb } })).toBe(false)
    expect(picksCurrency({ kind: 'cash', binding: { asset: thb } })).toBe(false)
  })

  it('offers no currency on wallets that hold more than fiat, or while unknown', () => {
    expect(picksCurrency({ kind: 'crypto', binding: 'any' })).toBe(false)
    expect(picksCurrency({ kind: 'exchange', binding: { market: 'spot' } })).toBe(false)
    expect(picksCurrency({ kind: 'loyalty', binding: 'any' })).toBe(false)
    expect(picksCurrency(undefined)).toBe(false)
  })
})

describe('walletOwnAsset', () => {
  it('takes the binding first', () => {
    expect(
      walletOwnAsset(overview({ kind: 'bank', binding: { asset: thb } }, [position('RUB', '5', '5')]), 'RUB'),
    ).toEqual(thb)
  })

  it('takes the largest position of an unbound wallet', () => {
    expect(
      walletOwnAsset(overview({ kind: 'bank', binding: 'any' }, [position('THB', '100', '250')]), 'RUB')?.symbol,
    ).toBe('THB')
  })

  it('takes the currency the account is kept in (Q72) on an empty account; what it holds wins', () => {
    expect(walletOwnAsset(overview({ kind: 'bank', binding: 'any', currency: 'THB' }), 'RUB')).toEqual(thb)
    const held = [position('RUB', '5', '5')]
    expect(walletOwnAsset(overview({ kind: 'bank', binding: 'any', currency: 'thb' }, held), 'USD')?.symbol).toBe('RUB')
  })

  it('skips an emptied position for a held one', () => {
    const positions = [position('USD', '0', '0'), position('THB', '100', '250')]
    expect(walletOwnAsset(overview({ kind: 'bank', binding: 'any' }, positions), 'RUB')?.symbol).toBe('THB')
  })

  it('falls back to the base currency on an empty wallet, as a fiat asset the core accepts', () => {
    const asset = walletOwnAsset(overview({ kind: 'bank', binding: 'any' }), 'RUB')
    expect(asset).toEqual(fiatRef('RUB'))
    expect(asset?.chain).toBe('fiat')
    expect(walletOwnAsset(overview({ kind: 'bank', binding: 'any' }), null)).toBeNull()
  })
})

describe('heldCurrencies and currencyChips', () => {
  it('lists held currencies by value, without emptied ones', () => {
    expect(
      heldCurrencies([position('USD', '1', '90'), position('THB', '1000', '2500'), position('EUR', '0', '0')]),
    ).toEqual(['THB', 'USD'])
  })

  it('puts the wallet own currency first, once', () => {
    expect(currencyChips('thb', ['USD', 'THB'])).toEqual(['THB', 'USD'])
    expect(currencyChips(undefined, ['USD'])).toEqual(['USD'])
  })

  it('reads a bound binding', () => {
    expect(boundAsset({ asset: thb })).toEqual(thb)
    expect(boundAsset('any')).toBeNull()
  })
})

describe('admitsCurrency (a part of an exchange, owner 30.11)', () => {
  it('lets a bound wallet take only its own asset', () => {
    expect(admitsCurrency({ kind: 'bank', binding: { asset: thb } }, 'THB')).toBe(true)
    expect(admitsCurrency({ kind: 'bank', binding: { asset: thb } }, 'RUB')).toBe(false)
  })
  it('lets cash and bank take any fiat but no crypto', () => {
    expect(admitsCurrency({ kind: 'cash', binding: 'any' }, 'THB')).toBe(true)
    expect(admitsCurrency({ kind: 'bank', binding: 'any' }, 'USDT')).toBe(false)
  })
  it('admits every wallet for a blank currency', () => {
    expect(admitsCurrency({ kind: 'bank', binding: { asset: thb } }, '')).toBe(true)
  })
})
