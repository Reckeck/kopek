import { describe, expect, it } from 'vitest'

import { amountTextSize } from './amount-input.lib'

describe('amountTextSize', () => {
  it('keeps the inline font for a short amount', () => {
    expect(amountTextSize('inline', '12 345')).toContain('text-2xl')
  })
  it('steps the inline font down once a number reaches seven characters', () => {
    expect(amountTextSize('inline', '123 456')).toContain('text-xl')
    expect(amountTextSize('inline', '123 456')).not.toContain('text-2xl')
  })
  it('steps it down further for millions', () => {
    expect(amountTextSize('inline', '1 234 567')).toContain('text-lg')
  })
  it('leaves the other sizes alone', () => {
    expect(amountTextSize('box', '1 234 567')).toBe('text-3xl font-medium')
  })
})
