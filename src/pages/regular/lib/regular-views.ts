/**
 * The views of «Регулярные» (owner, 27.11, Q33: fewer nested pages): the payments calendar, the utilities and the
 * reminders, `?view=` of the one page. The payments list went to «Автоматизации» (Q116, D1: one place for what
 * fires by itself); the calendar is the page's first view now.
 */
export const REGULAR_VIEWS = ['calendar', 'utilities', 'reminders'] as const

export type RegularView = (typeof REGULAR_VIEWS)[number]

/** The view a `?view=` names; the calendar for anything else. */
export function regularViewOf(value: unknown): RegularView {
  return REGULAR_VIEWS.find((view) => view === value) ?? 'calendar'
}
