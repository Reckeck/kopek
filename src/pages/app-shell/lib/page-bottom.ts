/**
 * The page's bottom (owner, 27.11; Q38): at most 30 px under the last block, and only when the page scrolls. It is the
 * padding of the page body, whose box is at least the scroller's height (`min-h-full`, border-box): a page that fits
 * keeps it inside that box and never scrolls; a longer one ends 24 px under its last block. What covers the scroller's
 * bottom comes on top of it, not instead: the phone's «+» (its box and the gap under it), or the gesture bar when no
 * bottom bar takes it.
 */
export type PageBottom = 'fab' | 'bar' | 'edge'

/** The gap under the last block, ≤ 30 px. */
export const PAGE_BOTTOM_GAP = '1.5rem'

/** The body's padding: the gap plus the inset the shell sets on the scroller. A full class string, as Tailwind reads it. */
export const PAGE_BOTTOM_CLASS = 'pb-[calc(1.5rem+var(--page-bottom-inset,0px))]'

/** What covers the bottom of the scroller: the «+» over a section root, nothing above the bottom bar, the gesture bar. */
export function pageBottomInset(bottom: PageBottom): string {
  if (bottom === 'fab') return 'calc(1rem + 3.75rem)'
  if (bottom === 'bar') return '0px'
  return 'var(--safe-bottom)'
}

/**
 * What the scroller keeps clear when something scrolls into view (a focused field, an opened row): the same inset, so the
 * «+» never ends up over the row the page just brought up (Q44). Set once on the scroller, next to `--page-bottom-inset`.
 */
export const PAGE_SCROLL_PADDING_BOTTOM = 'var(--page-bottom-inset, 0px)'
