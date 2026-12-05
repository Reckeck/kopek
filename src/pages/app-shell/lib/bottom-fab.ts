/**
 * The «+» button floats above the phone bar: its box (3.75rem) and the gap under it (1rem); it sits
 * 1rem from the right edge. The page keeps that room under its content (`pageBottomInset('fab')`) so the
 * button never covers the last row. A full class string, as Tailwind reads it from source.
 */
export const BOTTOM_FAB_CLASS = 'absolute right-4 bottom-full mb-4 size-15 rounded-full'

/** An account or sub-account page: a detail page whose «+» records an operation on that account (owner, 02.12). */
export const ACCOUNT_ROUTE = 'wallet'

/** The «+» floats over a section's root page and an account's page; other detail, settings or form pages have their own actions. */
export function showsBottomFab(routeName: unknown, roots: readonly string[]): boolean {
  return typeof routeName === 'string' && (routeName === ACCOUNT_ROUTE || roots.includes(routeName))
}

/** How far the page moves before the «+» reacts, so a finger's jitter does not flash it. */
export const FAB_SCROLL_STEP = 8
/** Near the top the «+» always shows: nothing is under it yet that it could cover. */
export const FAB_TOP_ZONE = 64

/**
 * The «+» steps aside while the page scrolls down, so it never sits on a row's amount, and comes back
 * on any scroll up or near the top (owner, 05.12). `from` is the last offset the decision was made at.
 */
export function fabHiddenAfterScroll(hidden: boolean, from: number, to: number): boolean {
  if (to <= FAB_TOP_ZONE) return false
  if (Math.abs(to - from) < FAB_SCROLL_STEP) return hidden
  return to > from
}
