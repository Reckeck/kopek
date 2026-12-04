import { describe, expect, it } from 'vitest'

import { presetQuery, readPreset } from './regular-preset'

describe('regular preset', () => {
  it('goes through the address and back', () => {
    const preset = { payee: 'Музыка', category: 'subscriptions', amount: '399', day: 15 }
    expect(readPreset(presetQuery(preset).preset)).toEqual(preset)
  })

  it('is none when absent or broken', () => {
    expect(readPreset(undefined)).toBeNull()
    expect(readPreset('{oops')).toBeNull()
  })
})
