import { groupByDay, groupByMonth } from '@/entities/transaction'
import { txMeta } from '@/shared/lib/transactions'

export interface FeedTotal {
  /** Net money in the base currency: what came in minus what went out. */
  amount: number
  /** Some operation had no price: the total leaves it out. */
  partial: boolean
}

export interface FeedDay {
  /** Local `YYYY-MM-DD`. */
  date: string
  rows: Transaction[]
  /** The whole day's total; `null` while the feed has not loaded the day to its end. */
  total: FeedTotal | null
  /** The month this day opens, in a feed that spans months: its key `YYYY-MM` and its total (same rule). */
  month: { key: string; total: FeedTotal | null } | null
}

/** Local calendar day of an operation, as the day groups cut it. */
function dayOf(tx: Transaction): string {
  const date = new Date(txMeta(tx).timestamp)
  return Number.isNaN(date.getTime()) ? txMeta(tx).timestamp.slice(0, 10) : date.toDateString()
}

/**
 * The feed's rows under day headers (budget rework, W1b). `shown` rows of `loaded` are drawn; a total counts the
 * whole day (or month) and not only the rows on screen, so it is given only when the day is loaded to its end: every
 * day but the last loaded one, and that one too once `loaded` is all `count` rows. A month header stands before the
 * first day of each month when the drawn rows span more than one — unless the month is a single day.
 */
export function feedDays(
  loaded: Transaction[],
  shown: number,
  count: number,
  fxPerUsd: number,
  rootOf: (storeId: string) => string,
  storeId: string | null = null,
): FeedDay[] {
  const days = groupByDay(loaded, fxPerUsd, rootOf, storeId)
  const months = groupByMonth(days)
  const whole = loaded.length >= count
  const out: FeedDay[] = []
  let left = Math.min(shown, loaded.length)
  for (const [at, day] of days.entries()) {
    if (left <= 0) break
    const rows = day.txs.slice(0, left)
    left -= rows.length
    const ended = whole || at < days.length - 1
    out.push({
      date: day.date,
      rows,
      total: ended ? { amount: day.totalBase, partial: day.partial } : null,
      month: null,
    })
  }
  if (new Set(out.map((day) => day.date.slice(0, 7))).size < 2) return out
  let open = ''
  let place = -1
  for (const day of out) {
    const key = day.date.slice(0, 7)
    if (key === open) continue
    open = key
    place = months.findIndex((month, index) => index > place && month.date === key)
    const month = months[place]
    // A month that is one day says nothing its day does not: no header, the day's own stands.
    if (!month || new Set(month.txs.map((tx) => dayOf(tx))).size < 2) continue
    const ended = whole || place < months.length - 1
    day.month = { key, total: ended ? { amount: month.totalBase, partial: month.partial } : null }
  }
  return out
}
