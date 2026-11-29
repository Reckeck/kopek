import { addMonths, termMonthsBetween } from './deposit-close'

/**
 * «Пополнение» of a term deposit (owner Q99): the core keeps the top-up window as whole months from «Открыт»
 * (`DepositTerms.topup_months`): `null` — no limit, `0` — only the opening day, `N` — until `N` months later. Money in
 * after it is refused (`DEPOSIT_TOPUP_CLOSED`); interest and the payout are not.
 */

export type TopupMode = 'any' | 'until' | 'none'
export const TOPUP_MODES: readonly TopupMode[] = ['any', 'until', 'none']
/** What the window is counted from: «Открыт» and the months of `DepositTerms`. */
export interface TopupWindow {
  opened_at?: string | null
  topup_months?: number | null
}

/** The window «До даты» starts with. */
export const DEFAULT_TOPUP_MONTHS = 1

export function topupModeOf(months: number | null | undefined): TopupMode {
  if (months == null) return 'any'
  return months === 0 ? 'none' : 'until'
}

/** The last day money may come in, `YYYY-MM-DD`; null without a window or an opening day. */
export function topupUntil(terms: TopupWindow): string | null {
  if (terms.topup_months == null || !terms.opened_at) return null
  return addMonths(terms.opened_at, terms.topup_months)
}

/** The whole months from «Открыт» to the picked last day of top-ups, at least 1. */
export function topupMonthsTo(opened: string, until: string): number {
  return termMonthsBetween(opened, until)
}

/** The window has closed by `today` (`YYYY-MM-DD`). */
export function topupClosed(terms: TopupWindow, today: string): boolean {
  const until = topupUntil(terms)
  return until !== null && today > until
}

/** The first day money no longer comes in, `YYYY-MM-DD`: the day after `topupUntil`; null without a window. */
export function topupClosedSince(terms: TopupWindow): string | null {
  const until = topupUntil(terms)
  if (!until) return null
  const [year, month, date] = until.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, date + 1)).toISOString().slice(0, 10)
}
