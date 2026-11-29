import { describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'

import { resolveTicker } from './resolve-ticker'

describe('resolveTicker', () => {
  it('keeps a currency code fiat without asking the search (owner, 29.11)', async () => {
    vi.mocked(call).mockClear()
    expect(await resolveTicker('rub')).toMatchObject({ symbol: 'RUB', chain: 'fiat' })
    expect(call).not.toHaveBeenCalled()
  })

  it('falls back to a bare ticker for an unknown coin', async () => {
    vi.mocked(call).mockRejectedValueOnce(new Error('offline'))
    expect(await resolveTicker('pepe')).toMatchObject({ symbol: 'PEPE', chain: null })
  })
})
