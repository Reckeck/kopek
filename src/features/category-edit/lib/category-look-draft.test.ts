import { describe, expect, it } from 'vitest'

import { cleanSymbol, lookInput, lookSummary, matchingIcons, sameLook } from './category-look-draft'

describe('cleanSymbol', () => {
  it('drops spaces and keeps at most two characters', () => {
    expect(cleanSymbol(' ЖК Х')).toBe('ЖК')
    expect(cleanSymbol('₽')).toBe('₽')
  })
  it('does not cut an emoji in half', () => {
    expect(cleanSymbol('💧💧💧')).toBe('💧💧')
  })
})

describe('sameLook', () => {
  it('compares kind, value and colour', () => {
    expect(sameLook({}, {})).toBe(true)
    expect(sameLook({ icon: { kind: 'emoji', value: '💧' } }, { icon: { kind: 'emoji', value: '💧' } })).toBe(true)
    expect(sameLook({ color: 'mint' }, { color: 'rose' })).toBe(false)
    expect(sameLook({ icon: { kind: 'symbol', value: 'A' } }, { icon: { kind: 'emoji', value: 'A' } })).toBe(false)
  })
})

describe('matchingIcons', () => {
  const words = (name: string) => (name === 'droplet' ? 'вода, капля' : '')
  it('finds by name and by keyword', () => {
    expect(matchingIcons('вода', words).map((entry) => entry.name)).toEqual(['droplet'])
    expect(matchingIcons('cart', words).map((entry) => entry.name)).toEqual(['shopping-cart'])
  })
  it('keeps every icon for an empty query', () => {
    expect(matchingIcons('  ', words).length).toBeGreaterThan(18)
  })
})

describe('lookInput', () => {
  it('sends both fields so an absent one clears it', () => {
    expect(lookInput('water', {})).toEqual({ key: 'water', icon: undefined, color: undefined })
  })
})

describe('lookSummary', () => {
  const words: Record<string, string> = {
    'categoriesScreen.edit.look.icon': 'own icon',
    'categoriesScreen.edit.look.emoji': 'emoji',
    'categoryIcon.colors.green': 'green',
  }
  const say = (key: string) => words[key] ?? key
  it('is null for the built-in look', () => expect(lookSummary({}, say)).toBeNull())
  it('joins the kind of icon and the colour', () => {
    expect(lookSummary({ icon: { kind: 'lucide', value: 'cat' }, color: 'green' }, say)).toBe('Own icon · Green')
    expect(lookSummary({ icon: { kind: 'emoji', value: 'x' } }, say)).toBe('Emoji')
    expect(lookSummary({ color: 'green' }, say)).toBe('Green')
  })
})
