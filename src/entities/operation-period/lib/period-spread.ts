import { decimalCmp, decimalSub, parseDecimal } from '@/shared/lib/decimal'
import { formatMoney } from '@/shared/lib/format'

import { periodMonths, spansMonths } from './period-form'

/** Why a spread cannot be saved, as the message key under `period.error.*` (spec redesign-b B6, core P5, P6). */
export type SpreadProblem = 'spreadMonths' | 'shareAmount' | 'spreadSum'

/**
 * What of `amount` the shares leave unspread (`amount − Σ shares`, exact), or `null` while a number is missing. This is
 * the sum check of B6, never a share computation: the shares themselves come from `preview_spread` or the user.
 */
export function spreadRest(amount: string, shares: readonly MonthShare[]): string | null {
  let rest: string | null = parseDecimal(amount)
  for (const share of shares)
    rest = rest === null || parseDecimal(share.amount) === null ? null : decimalSub(rest, share.amount)
  return rest
}

/** The shares name every month of the period once, in order. */
export function sharesFitPeriod(period: OpPeriod, shares: readonly MonthShare[]): boolean {
  const months = periodMonths(period)
  return shares.length === months.length && shares.every((share, index) => share.month === months[index])
}

/** What stops the spread from being saved, or `null`; a period inside one month carries no spread at all (P8). */
export function spreadProblem(amount: string, period: OpPeriod | null, spread: Spread | null): SpreadProblem | null {
  if (!spread || !period || !spansMonths(period)) return null
  if (!sharesFitPeriod(period, spread.shares)) return 'spreadMonths'
  if (spread.shares.some((share) => parseDecimal(share.amount) === null || share.amount.trim().startsWith('-')))
    return 'shareAmount'
  const rest = spreadRest(amount, spread.shares)
  return rest !== null && decimalCmp(rest, '0') === 0 ? null : 'spreadSum'
}

/** Manual rows to type: one empty share per month of the period. */
export const emptyShares = (period: OpPeriod): MonthShare[] =>
  periodMonths(period).map((month) => ({ month, amount: '' }))

/**
 * The field message of a spread problem; the rest is grouped and marked like the badge's `<Money>`.
 * `t` is `useI18n`'s or `i18n.global.t`.
 */
export function spreadMessage(
  problem: SpreadProblem,
  amount: string,
  shares: readonly MonthShare[],
  currency: string,
  t: (key: string, params?: Record<string, unknown>) => string,
): string {
  // money: plain — the rest is a part of a field message's text
  const rest = formatMoney(spreadRest(amount, shares) ?? '0', { currency })
  return t(`period.error.${problem}`, { rest })
}
