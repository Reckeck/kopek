import { describe, expect, it } from 'vitest'

import { blockOf } from './use-vault-browser'

describe('vault browser blocks', () => {
  it('tells a release backend and a locked vault from an ordinary error', () => {
    expect(blockOf(null)).toBeNull()
    expect(blockOf({ code: 'REQUIRES_UNLOCK', message: 'locked' })).toBe('locked')
    expect(blockOf('Command dev_vault_overview not found')).toBe('release')
    expect(blockOf({ code: 'UNKNOWN_COMMAND', message: 'dev_vault_overview' })).toBe('release')
    expect(blockOf({ code: 'IO', message: 'disk' })).toBeNull()
  })
})
