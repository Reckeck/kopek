/**
 * The views of «Операции» (owner, 27.11, Q33/Q49: fewer nested pages): the list, the spending calendar, the bonuses,
 * the taxes paid and the crypto module's operations — once pages of their own (`/transactions/calendar`, `/transactions/bonuses`,
 * `/transactions/crypto`), now `?view=` of the one page. The crypto view exists only while the module shows.
 */
export const OPS_VIEWS = ['list', 'calendar', 'bonuses', 'taxes', 'crypto'] as const

export type OpsView = (typeof OPS_VIEWS)[number]

/** The views the switch offers: the crypto one only with the module on (owner, Q17). */
export function opsViews(cryptoOn: boolean): OpsView[] {
  return OPS_VIEWS.filter((view) => view !== 'crypto' || cryptoOn)
}

/** The view a `?view=` names; the list for anything else, and for the crypto view while the module is hidden. */
export function opsViewOf(value: unknown, cryptoOn: boolean): OpsView {
  return opsViews(cryptoOn).find((view) => view === value) ?? 'list'
}

/** The query of a view: the list has none. */
export function opsViewQuery(view: OpsView): Record<string, string> {
  return view === 'list' ? {} : { view }
}
