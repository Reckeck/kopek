/**
 * The two parts of «Счета и напоминания» (budget-v2 D12; the route is `money-bills`): the utilities and the reminders,
 * one under the other with no tabs. A link may still carry `?view=` of a part, which then scrolls into view.
 */
export const REGULAR_VIEWS = ['utilities', 'reminders'] as const

export type RegularView = (typeof REGULAR_VIEWS)[number]

/** The part a `?view=` names; null for anything else. */
export function regularViewOf(value: unknown): RegularView | null {
  return REGULAR_VIEWS.find((view) => view === value) ?? null
}
