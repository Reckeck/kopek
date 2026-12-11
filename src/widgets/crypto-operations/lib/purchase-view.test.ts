import { describe, expect, it } from 'vitest'

import { cryptoOpIcon, opTitle } from './op-view'
import { mainLeg, purchasePlace, purchasePrice, walletOfAccount } from './purchase-view'

const leg = (direction: 'in' | 'out', symbol: string): CryptoOpLeg => ({
  direction,
  symbol,
  asset_key: symbol,
  amount: '1',
})
const node = (id: string, account?: string, children: StoreTreeNode[] = []) =>
  ({ store: { id, crypto_account_id: account }, children }) as unknown as StoreTreeNode

describe('a purchase in words and figures', () => {
  it('signs the price by where the money went', () => {
    expect(purchasePrice({ price: '1200', state: 'cleared' })).toBe('-1200')
    expect(purchasePrice({ price: '340', state: 'pending' })).toBe('-340')
    expect(purchasePrice({ price: '2150', state: 'refund' })).toBe('2150')
    expect(purchasePrice({ state: 'cleared' })).toBeNull()
  })

  it('names the place by what is known', () => {
    expect(purchasePlace({ city: 'Invented City', country: 'THA' }, 'en')).toBe('Invented City, Thailand')
    expect(purchasePlace({ country: 'THA' }, 'en')).toBe('Thailand')
    expect(purchasePlace({ city: 'Invented City' }, 'en')).toBe('Invented City')
    expect(purchasePlace({}, 'en')).toBe('')
  })

  it('titles the row with the shop and falls back to the move', () => {
    const t = (key: string) => key
    const row = { kind: 'transfer' as const, legs: [leg('out', 'USDT')] }
    const purchase: CryptoOpPurchase = {
      shop: ' Invented Cafe ',
      state: 'cleared',
      categories_guessed: false,
      attached: false,
    }
    expect(opTitle({ ...row, purchase }, t)).toBe('Invented Cafe')
    expect(opTitle({ ...row, purchase: { ...purchase, shop: undefined } }, t)).toBe(
      'cryptoTrack.operations.rowTitle.sent',
    )
    expect(cryptoOpIcon({ ...row, purchase })).not.toBe(cryptoOpIcon(row))
  })
})

describe('mainLeg', () => {
  it('leads with what came in, the rest follows', () => {
    const [out, back] = [leg('out', 'ETH'), leg('in', 'USDT')]
    expect(mainLeg([out, back])).toEqual({ main: back, rest: [out] })
    expect(mainLeg([out])).toEqual({ main: out, rest: [] })
    expect(mainLeg([])).toEqual({ main: null, rest: [] })
  })
})

describe('walletOfAccount', () => {
  it('finds the wallet at any depth', () => {
    const tree = [node('cash'), node('exchange', undefined, [node('spot', 'acc')])]
    expect(walletOfAccount(tree, 'acc')?.store.id).toBe('spot')
    expect(walletOfAccount(tree, 'other')).toBeNull()
  })
})
