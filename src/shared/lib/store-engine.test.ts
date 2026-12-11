import { describe, expect, it } from 'vitest'

import { isEngineWallet, withoutEngineWallets } from './store-engine'

const node = (id: string, crypto_account_id?: string) =>
  ({ store: { id, crypto_account_id }, children: [] }) as unknown as StoreTreeNode

describe('engine wallet', () => {
  it('is a store with a link to the crypto module, and only its own link counts', () => {
    expect(isEngineWallet({ crypto_account_id: 'acc' })).toBe(true)
    expect(isEngineWallet({})).toBe(false)
    expect(isEngineWallet(null)).toBe(false)
  })

  it('drops the wallets the module reads from a list', () => {
    const list = [node('bank'), node('wallet', 'acc'), node('exchange')]
    expect(withoutEngineWallets(list).map((item) => item.store.id)).toEqual(['bank', 'exchange'])
  })
})
