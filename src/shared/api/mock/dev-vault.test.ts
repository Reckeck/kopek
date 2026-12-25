import { describe, expect, it } from 'vitest'

import registry from './dev-vault-registry.json'
import { devVaultCommands, maskDevRecord } from './dev-vault'

const MASK = registry.mask
const run = <Out>(cmd: string, input?: unknown) =>
  devVaultCommands[cmd]({ cmd, args: input === undefined ? undefined : { input }, body: undefined }) as Promise<Out>

describe('mock dev vault browser', () => {
  it('masks like the backend: secret collections, secret fields, credential keys and addresses', () => {
    expect(maskDevRecord('attachment_keys', { id: 'a', key: 'k', none: null })).toEqual({
      id: MASK,
      key: MASK,
      none: null,
    })
    expect(maskDevRecord('workflow_vars', { name: 'rate', value: 'v', meta: { value: 1 } })).toEqual({
      name: 'rate',
      value: MASK,
      meta: { value: 1 },
    })
    expect(maskDevRecord('data_sources', { name: 'Bank', url: 'https://x/y' })).toEqual({ name: 'Bank', url: MASK })
    expect(
      maskDevRecord('contacts', {
        apiKey: 'k',
        token_name: 'USDT',
        note: 'https://host/x?token=1',
        site: 'https://host/x',
      }),
    ).toEqual({ apiKey: MASK, token_name: 'USDT', note: MASK, site: 'https://host/x' })
    expect(maskDevRecord('sync', { batches: [{ key: 'stores:1', before: { value: '{"name":"x"}' } }] })).toEqual({
      batches: [{ key: 'stores:1', before: { value: MASK } }],
    })
  })

  it('never answers with a seeded secret, in a row, a record or a search', async () => {
    const overview = await run<DevVaultOverview>('dev_vault_overview')
    let output = JSON.stringify(overview)
    for (const { name } of overview.collections) {
      const page = await run<DevRecordsPage>('dev_vault_records', {
        collection: name,
        offset: 0,
        limit: 5,
        query: null,
      })
      output += JSON.stringify(page)
      if (page.items.length) output += JSON.stringify(await run('dev_vault_record', { collection: name, index: 0 }))
      const found = await run<DevRecordsPage>('dev_vault_records', {
        collection: name,
        offset: 0,
        limit: 5,
        query: 'mock-',
      })
      expect(found.items.filter((row) => row.masked)).toEqual([])
    }
    for (const secret of [
      'mock-api-key',
      'mock-api-secret',
      'mock-sealing-key',
      'mock-blockscout-key',
      'mock-var-value',
    ]) {
      expect(output).not.toContain(secret)
    }
    expect(overview.collections.filter((row) => row.masked).map((row) => row.name)).toEqual(registry.secret_collections)
  })

  it('pages and refuses an unknown collection', async () => {
    const overview = await run<DevVaultOverview>('dev_vault_overview')
    const largest = overview.collections.reduce((best, row) => (row.count > best.count ? row : best))
    expect(largest.count).toBeGreaterThan(3)
    const page = await run<DevRecordsPage>('dev_vault_records', {
      collection: largest.name,
      offset: 1,
      limit: 2,
      query: null,
    })
    expect(page.items.map((row) => row.index)).toEqual([1, 2])
    expect(page.total).toBe(largest.count)
    expect(() => run('dev_vault_records', { collection: 'nope', offset: 0, limit: 1, query: null })).toThrow()
  })
})
