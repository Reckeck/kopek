/**
 * The views of «Регулярные» (owner, 27.11, Q33: fewer nested pages): the payments list, their calendar, the utilities
 * and the reminders — once pages of their own (`/money/regular/calendar`, `/money/regular/utilities`,
 * `/automations/reminders`), now `?view=` of the one page.
 */
export const REGULAR_VIEWS = ['list', 'calendar', 'utilities', 'reminders'] as const

export type RegularView = (typeof REGULAR_VIEWS)[number]

/** The view a `?view=` names; the list for anything else. */
export function regularViewOf(value: unknown): RegularView {
  return REGULAR_VIEWS.find((view) => view === value) ?? 'list'
}
