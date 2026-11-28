import { describe, expect, it } from 'vitest'

import { typedWordMatches } from './typed-word'

describe('typedWordMatches', () => {
  it('takes the word in any case and with spaces around it', () => {
    expect(typedWordMatches(' удалить ', 'УДАЛИТЬ')).toBe(true)
    expect(typedWordMatches('DELETE', 'DELETE')).toBe(true)
  })

  it('refuses a part of the word or another word', () => {
    expect(typedWordMatches('УДАЛ', 'УДАЛИТЬ')).toBe(false)
    expect(typedWordMatches('', 'УДАЛИТЬ')).toBe(false)
  })
})
