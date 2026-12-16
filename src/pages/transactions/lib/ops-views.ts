/**
 * The views of «Операции» (owner, 27.11, Q33/Q49: fewer nested pages): the list, what the bank's notifications brought,
 * the spending calendar, the bonuses, the taxes paid, the conversion report and the crypto module's operations — some
 * once pages of their own (`/money/operations/calendar`, `/money/operations/bonuses`, `/money/operations/crypto`), now
 * `?view=` of the one page. A view of a hidden area (the advanced level, the crypto module) is not offered.
 */
export const OPS_VIEWS = ['list', 'bank', 'calendar', 'bonuses', 'taxes', 'conversion', 'crypto'] as const

export type OpsView = (typeof OPS_VIEWS)[number]

/**
 * Whether a view shows: the bonuses and the taxes are the advanced level's, the bank one a phone's that reads bank
 * notifications, the conversion one the vault's with a price in another currency, the crypto one the module's.
 */
export type OpsViewShown = (view: OpsView) => boolean

/** The views the switch offers: the list and the calendar always, the others while their area shows (owner, Q17; spec app-levels D7). */
export function opsViews(shown: OpsViewShown): OpsView[] {
  return OPS_VIEWS.filter(shown)
}

/** The view a `?view=` names; the list for anything else, and for a view whose area is hidden. */
export function opsViewOf(value: unknown, shown: OpsViewShown): OpsView {
  return opsViews(shown).find((view) => view === value) ?? 'list'
}

/** The query of a view: the list has none. */
export function opsViewQuery(view: OpsView): Record<string, string> {
  return view === 'list' ? {} : { view }
}
