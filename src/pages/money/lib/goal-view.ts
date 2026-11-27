import { txLegs, txMeta } from '@/shared/lib/transactions'

/** `YYYY-MM` of an ISO date or date-time. */
export const monthOf = (iso: string): string => iso.slice(0, 7)

/** Whole months from `from` to `to` (`YYYY-MM`), negative when `to` is earlier. */
export function monthsBetween(from: string, to: string): number {
  const [fromYear, fromMonth] = from.split('-').map(Number)
  const [toYear, toMonth] = to.split('-').map(Number)
  return (toYear - fromYear) * 12 + (toMonth - fromMonth)
}

/** The month `count` months after `month` (`YYYY-MM`). */
export function addMonths(month: string, count: number): string {
  const [year, index] = month.split('-').map(Number)
  const total = year * 12 + (index - 1) + count
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** One operation that moved money into or out of the goal's wallets, in the goal's currency. */
export interface GoalMove {
  tx: Transaction
  /** `YYYY-MM` of the money's date. */
  month: string
  /** Signed: a deposit is positive. */
  amount: number
}

/**
 * What `tx` put into the wallets of `scope` (their principal legs), in `currency`: a leg in the goal's own currency
 * counts as is, a leg of another asset by its USD stamp when the goal is in dollars; anything else is unknown (`null`).
 * A move between two wallets of the goal nets out to zero.
 */
export function goalNet(tx: Transaction, scope: ReadonlySet<string>, currency: string): number | null {
  const code = currency.toLowerCase()
  let net = 0
  let known = false
  for (const leg of txLegs(tx)) {
    if (leg.role !== 'principal' || !scope.has(leg.store_id)) continue
    const amount = Number(leg.amount)
    if (leg.asset.symbol.toLowerCase() === code) net += amount
    else if (code === 'usd' && leg.price_usd !== null) net += amount * Number(leg.price_usd)
    else return null
    known = true
  }
  return known ? net : null
}

/** The goal's moves among `items` (newest first as the journal lists them), the ones with a known non-zero sum. */
export function goalMoves(items: readonly Transaction[], scope: ReadonlySet<string>, currency: string): GoalMove[] {
  const moves: GoalMove[] = []
  for (const tx of items) {
    const amount = goalNet(tx, scope, currency)
    if (amount) moves.push({ tx, month: monthOf(txMeta(tx).timestamp), amount })
  }
  return moves
}

/** The saved sum at the end of each month from `start` to `now`: today's `saved` less what came in after that month. */
export function savedSeries(
  saved: number,
  start: string,
  now: string,
  moves: readonly GoalMove[],
): { month: string; value: number }[] {
  const span = Math.max(0, monthsBetween(start, now))
  return Array.from({ length: span + 1 }, (_unused, index) => {
    const month = addMonths(start, index)
    const later = moves.reduce((sum, move) => (move.month > month ? sum + move.amount : sum), 0)
    return { month, value: Math.max(0, saved - later) }
  })
}

/** How many recent months the pace without a forecast averages. */
export const GOAL_PACE_MONTHS = 3

export interface GoalForecast {
  /** «Темп сейчас»: what a month brings the goal now. */
  pace: number
  /** «Нужно»: a month's share to make the deadline; `null` without one. */
  need: number | null
  /** The pace is short of the need: «Нужно» turns red. */
  behind: boolean
  /** «При текущем темпе»: the month (`YYYY-MM`) the target is reached; `null` when the goal does not grow. */
  reachBy: string | null
  done: boolean
}

/**
 * The goal's forecast (boards 529264, 995356): the core's date at the recent pace, and the pace that date implies, so
 * «Темп сейчас» and «При текущем темпе» agree; without a core date the average of the last months' moves.
 */
export function goalForecast(progress: GoalProgress, moves: readonly GoalMove[], now: string): GoalForecast {
  const target = Number(progress.goal.target_amount)
  const saved = Number(progress.saved)
  const left = Math.max(0, target - saved)
  const need = progress.need_per_month === null ? null : Number(progress.need_per_month)
  if (left === 0) return { pace: 0, need, behind: false, reachBy: now, done: true }
  let pace: number
  let reachBy: string | null = null
  if (progress.forecast && progress.accumulating) {
    reachBy = monthOf(progress.forecast)
    pace = left / Math.max(1, monthsBetween(now, reachBy))
  } else {
    const months = Math.min(GOAL_PACE_MONTHS, Math.max(1, monthsBetween(monthOf(progress.goal.starts_at), now) + 1))
    const first = addMonths(now, 1 - months)
    pace = Math.max(
      0,
      moves.reduce((sum, move) => (move.month >= first && move.month <= now ? sum + move.amount : sum), 0) / months,
    )
    if (pace > 0) reachBy = addMonths(now, Math.ceil(left / pace))
  }
  return { pace, need, behind: need !== null && pace + 0.005 < need, reachBy, done: false }
}

/** The month the chart runs to: the deadline, else the forecast, else a year on; never before next month. */
export function goalEnd(progress: GoalProgress, forecast: GoalForecast, now: string): string {
  const end = progress.goal.deadline ? monthOf(progress.goal.deadline) : (forecast.reachBy ?? addMonths(now, 12))
  return end > now ? end : addMonths(now, 1)
}
