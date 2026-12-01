import { describe, expect, it } from 'vitest'

import { typedWordMatches } from './typed-word'

describe('typedWordMatches', () => {
  it('ignores case and outer spaces', () => {
    expect(typedWordMatches('  wipe ', 'WIPE')).toBe(true)
    expect(typedWordMatches('стереть', 'СТЕРЕТЬ')).toBe(true)
  })
  it('refuses anything else', () => {
    expect(typedWordMatches('', 'WIPE')).toBe(false)
    expect(typedWordMatches('wipes', 'WIPE')).toBe(false)
  })
})
