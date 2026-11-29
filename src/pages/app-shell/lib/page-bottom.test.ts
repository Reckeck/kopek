import { describe, expect, it } from 'vitest'

import { PAGE_BOTTOM_CLASS, PAGE_BOTTOM_GAP, PAGE_SCROLL_PADDING_BOTTOM, pageBottomInset } from './page-bottom'

describe('page bottom', () => {
  it('keeps at most 30 px under the last block, the inset on top', () => {
    expect(Number.parseFloat(PAGE_BOTTOM_GAP) * 16).toBeLessThanOrEqual(30)
    expect(PAGE_BOTTOM_CLASS).toBe(`pb-[calc(${PAGE_BOTTOM_GAP}+var(--page-bottom-inset,0px))]`)
  })

  it('clears the «+» box and the gap under it over a section root', () => {
    expect(pageBottomInset('fab')).toBe('calc(1rem + 3.75rem)')
  })

  it('adds nothing above the bottom bar and the gesture bar without it', () => {
    expect(pageBottomInset('bar')).toBe('0px')
    expect(pageBottomInset('edge')).toBe('var(--safe-bottom)')
  })

  it('keeps the same inset clear for what scrolls into view', () => {
    expect(PAGE_SCROLL_PADDING_BOTTOM).toContain('--page-bottom-inset')
  })
})
