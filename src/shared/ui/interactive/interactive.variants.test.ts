import { describe, expect, it } from 'vitest'

import { interactiveVariants } from './interactive.variants'

const kinds = ['row', 'card', 'text', 'overlay'] as const
const SIZE_STATES =
  /(?:hover|focus-visible|active):(?:[\w-]+:)*(?:p[trblxy]?-|m[trblxy]?-|w-|h-|size-|border(?!-)|border-\d|font-|text-(?:xs|sm|base|lg))/

describe('interactiveVariants', () => {
  it.each(kinds)('%s shows a keyboard ring and never changes size', (kind) => {
    const classes = interactiveVariants({ kind })
    expect(classes).toContain('focus-visible:ring-2')
    expect(classes).toContain('focus-visible:ring-ring')
    expect(classes).toContain('outline-none')
    expect(classes).not.toMatch(SIZE_STATES)
  })

  it.each(['row', 'overlay'] as const)('%s tints the background only under a fine pointer', (kind) => {
    const classes = interactiveVariants({ kind })
    expect(classes).toContain('pointer-fine:hover:bg-hover')
    expect(classes).not.toMatch(/(?<![\w:-])hover:bg-/)
  })

  it('card lays the tint over its own colour, only under a fine pointer', () => {
    const classes = interactiveVariants({ kind: 'card' })
    expect(classes).toContain('pointer-fine:hover:shadow-[inset_0_0_0_100vmax_var(--color-hover)]')
    expect(classes).not.toMatch(/hover:bg-/)
  })

  it('row and overlay tint on keyboard focus too, card and text do not', () => {
    expect(interactiveVariants({ kind: 'row' })).toContain('focus-visible:bg-hover')
    expect(interactiveVariants({ kind: 'overlay' })).toContain('focus-visible:bg-hover')
    expect(interactiveVariants({ kind: 'card' })).not.toContain('focus-visible:bg-hover')
    expect(interactiveVariants({ kind: 'text' })).not.toContain('bg-hover')
  })

  it('row rings inside, card rings outside with a gap, overlay covers its parent', () => {
    expect(interactiveVariants({ kind: 'row' })).toContain('focus-visible:ring-inset')
    expect(interactiveVariants({ kind: 'card' })).toContain('focus-visible:ring-offset-1')
    expect(interactiveVariants({ kind: 'overlay' })).toContain('absolute inset-0')
  })

  it('text turns ink on hover, or underlines with `underline`', () => {
    expect(interactiveVariants({ kind: 'text' })).toContain('hover:text-foreground')
    const underlined = interactiveVariants({ kind: 'text', underline: true })
    expect(underlined).toContain('hover:underline')
    expect(underlined).not.toContain('hover:text-foreground')
  })
})
