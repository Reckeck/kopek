/**
 * The views of «Платежи» (budget rework W2, D8; the route stays `money-regular`), `?view=` of the one page. The month's
 * payments are the page itself, as a list (the first view) or a calendar — an icon toggle; the utilities and the
 * reminders open from its «Ещё» rows and lead back with a chip. The full manager of what fires by itself stays
 * «Автоматизации» (Q116, D1), a row of the advanced level.
 */
export const REGULAR_VIEWS = ['list', 'calendar', 'utilities', 'reminders'] as const

export type RegularView = (typeof REGULAR_VIEWS)[number]

/** The view a `?view=` names; the list for anything else. */
export function regularViewOf(value: unknown): RegularView {
  return REGULAR_VIEWS.find((view) => view === value) ?? 'list'
}

/** The page's own two pictures of the payments; the other views open over it. */
export function isMainView(view: RegularView): boolean {
  return view === 'list' || view === 'calendar'
}
