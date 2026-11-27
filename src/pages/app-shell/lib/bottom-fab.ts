/**
 * The «+» button floats above the phone bar: its box (3.75rem) and the gap under it (1rem); it sits
 * 1rem from the right edge. The page keeps that room under its content (`pageBottomInset('fab')`) so the
 * button never covers the last row. A full class string, as Tailwind reads it from source.
 */
export const BOTTOM_FAB_CLASS = 'absolute right-4 bottom-full mb-4 size-15 rounded-full'

/** The «+» floats only over a section's root page; a detail, settings or form page has its own actions. */
export function showsBottomFab(routeName: unknown, roots: readonly string[]): boolean {
  return typeof routeName === 'string' && roots.includes(routeName)
}
