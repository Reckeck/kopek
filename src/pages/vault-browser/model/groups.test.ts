import { describe, expect, it } from 'vitest'

import registry from '@/shared/api/mock/dev-vault-registry.json'

import { OTHER_GROUP, VAULT_GROUPS, groupCollections, groupOf } from './groups'

const collection = (name: string): DevCollection => ({
  name,
  kind: 'list',
  count: 0,
  approx_bytes: 2,
  scope: 'synced',
  rule: 'records',
  masked: false,
})

describe('vault browser groups', () => {
  // `registry.fields` is `VaultDoc`'s field list, kept equal to Rust by a test of `vault_browser`.
  it('puts every VaultDoc field into exactly one group', () => {
    const placed = VAULT_GROUPS.flatMap((group) => group.collections)
    expect(new Set(placed).size).toBe(placed.length)
    expect(registry.fields.filter((name) => groupOf(name) === OTHER_GROUP)).toEqual([])
    expect(placed.filter((name) => !registry.fields.includes(name))).toEqual([])
  })

  it('keeps the table order, drops empty groups and shows an unknown field under «other»', () => {
    const groups = groupCollections(['transactions', 'brand_new', 'version', 'stores'].map(collection))
    expect(groups.map((group) => [group.id, group.collections.map((row) => row.name)])).toEqual([
      ['vault', ['version']],
      ['money', ['stores', 'transactions']],
      ['other', ['brand_new']],
    ])
  })
})
