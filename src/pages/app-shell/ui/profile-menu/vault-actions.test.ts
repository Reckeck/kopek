import { describe, expect, it } from 'vitest'

import { vaultActionIds } from './vault-actions'

const recent = { path: '/v.wallet' } as RecentVault

describe('vaultActionIds', () => {
  it('offers switch with a password and forget with a history row; sending always', () => {
    expect(vaultActionIds(true, recent)).toEqual(['switch', 'transfer', 'forget'])
    expect(vaultActionIds(false, recent)).toEqual(['transfer', 'forget'])
    expect(vaultActionIds(true, undefined)).toEqual(['switch', 'transfer'])
  })
})
