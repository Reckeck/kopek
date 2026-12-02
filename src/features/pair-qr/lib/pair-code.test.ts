import { describe, expect, it } from 'vitest'

import { groupPairCode, pairCodeError, svgDataUrl } from './pair-code'

describe('pair code', () => {
  it('accepts exactly six digits (spaces around are ignored)', () => {
    expect(pairCodeError('482913')).toBeNull()
    expect(pairCodeError(' 482913 ')).toBeNull()
  })

  it('refuses empty, short, long and non-digit input with a message', () => {
    for (const bad of ['', '1234', '1234567', '12a456', '482 913']) expect(pairCodeError(bad)).toBeTruthy()
  })

  it('groups the digits in threes', () => {
    expect(groupPairCode('482913')).toBe('482 913')
  })

  it('wraps the svg as an image source', () => {
    expect(svgDataUrl('<svg a="1"/>')).toBe('data:image/svg+xml;utf8,%3Csvg%20a%3D%221%22%2F%3E')
  })
})
