import { describe, expect, it } from 'vitest'

import { settingsTarget } from './settings-link'

describe('settingsTarget', () => {
  it('leaves a route without the key alone', () => {
    expect(settingsTarget({})).toBeNull()
  })

  it('opens the page, a section of it or a screen for an old group', () => {
    expect(settingsTarget({ settings: 'list' })).toEqual({ name: 'settings' })
    expect(settingsTarget({ settings: 'accounting', section: 'rates' })).toEqual({
      name: 'settings',
      query: { section: 'accounting' },
    })
    expect(settingsTarget({ settings: 'crypto' })).toEqual({ name: 'settings', query: { section: 'sources' } })
    expect(settingsTarget({ settings: 'sync' })).toEqual({ name: 'settings', query: { section: 'sync' } })
  })
})
