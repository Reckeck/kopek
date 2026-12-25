import { describe, expect, it } from 'vitest'

import { optionalName } from './optional-name'

const resolve = (id: string, fallback: string) => (id === 'cafe' ? 'Кафе' : fallback)

describe('optionalName', () => {
  it('uses the resolved category name', () => {
    expect(optionalName('cafe', 'cafe', resolve, 'Без категории')).toBe('Кафе')
  })
  it('names spending without a category (empty id, empty name)', () => {
    expect(optionalName('', '', resolve, 'Без категории')).toBe('Без категории')
  })
  it('falls back to the row name, then to the placeholder', () => {
    expect(optionalName('gone', 'Старая', resolve, 'Без категории')).toBe('Старая')
    expect(optionalName('gone', '', resolve, 'Без категории')).toBe('Без категории')
  })
})
