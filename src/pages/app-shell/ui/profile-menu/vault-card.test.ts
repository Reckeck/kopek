import { describe, expect, it } from 'vitest'

import { navRowIds, newestAt } from './vault-card'

describe('vault card', () => {
  it('picks the newest moment and skips the unset ones', () => {
    expect(newestAt(['2026-11-20T10:00:00Z', null, '2026-11-26T09:00:00Z', undefined])).toBe('2026-11-26T09:00:00Z')
    expect(newestAt([null, undefined])).toBeNull()
  })

  it('leaves Settings and Lock to the desktop sidebar', () => {
    const ids = ['settings', 'rules', 'automations', 'sync', 'tools', 'lock']
    expect(navRowIds(ids, true)).toEqual(ids)
    expect(navRowIds(ids, false)).toEqual(['rules', 'automations', 'sync', 'tools'])
  })
})
