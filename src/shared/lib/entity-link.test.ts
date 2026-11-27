import { describe, expect, it } from 'vitest'

import { entityLocation, entityPage, pageEntityKey } from './entity-link'

describe('entity pages', () => {
  it('leads an asset to its screen, colons in the key and all', () => {
    const page = entityPage({ kind: 'asset', id: 'token:ethereum:USDT:0xdac1' })
    expect(page).toEqual({ name: 'capital-asset', params: { id: 'token:ethereum:USDT:0xdac1' } })
    expect(pageEntityKey(page)).toBe('asset:token:ethereum:USDT:0xdac1')
    expect(entityLocation({ kind: 'asset', id: 'coin:bitcoin' }, { open: 'tx:t1' })).toEqual({
      name: 'capital-asset',
      params: { id: 'coin:bitcoin' },
    })
  })

  it('keeps a card for an entity without a page', () => {
    expect(entityPage({ kind: 'alert', id: 'a1' })).toBeNull()
    expect(entityLocation({ kind: 'alert', id: 'a1' }, {})).toEqual({ query: { open: 'alert:a1' } })
  })
})
