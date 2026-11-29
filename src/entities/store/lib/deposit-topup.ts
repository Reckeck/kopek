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

/** A wallet a money-in picker may mark: a deposit's window lives in its terms. */
interface TopupWallet {
  id: string
  deposit?: TopupWindow | null
}

/**
 * Q106: the wallets that no longer take money in on `day` (`YYYY-MM-DD`, the form's date), each with `reason` for the
 * first closed day, for the `marks` of a «Куда» picker; shown disabled, never hidden.
 */
export function topupMarks(
  wallets: readonly TopupWallet[],
  day: string,
  reason: (since: string) => string,
): Record<string, { disabled: string }> {
  const marks: Record<string, { disabled: string }> = {}
  for (const wallet of wallets) {
    const since = wallet.deposit && topupClosed(wallet.deposit, day) ? topupClosedSince(wallet.deposit) : null
    if (since) marks[wallet.id] = { disabled: reason(since) }
  }
  return marks
}

/** Q106: the window outlasts the term (both set); the core refuses such terms. */
export function topupTooLong(topupMonths: number | null | undefined, termMonths: number | null | undefined): boolean {
  return topupMonths != null && termMonths != null && topupMonths > termMonths
}
