import { txIsMove, txPrincipalLegs } from '@/shared/lib/transactions'

import { type AccountReading, readingLegValue } from './account-reading'
import type { BalanceDay } from './balance-chart'

/** The month card of «Account — balance history» (board 442549): what came, what went where, the lowest balance. */
export interface MonthSummary {
  month: string
  inflow: number
  /** What went out as spending: the month's outflow less the moves to the user's other accounts. */
  spent: number
  /** What went to the user's other accounts. */
  moved: number
  lowest: BalanceDay | null
}

/** The base value (or the reading's, Q72) of what left the account (`ids`: it and its sub-accounts) in one operation. */
function outOf(tx: Transaction, ids: ReadonlySet<string>, fxPerUsd: number, reading?: AccountReading): number {
  return txPrincipalLegs(tx)
    .filter((leg) => ids.has(leg.store_id) && Number(leg.amount) < 0 && !(leg.to_store_id && ids.has(leg.to_store_id)))
    .reduce(
      (sum, leg) =>
        sum +
        Math.abs(
          reading
            ? readingLegValue(leg, fxPerUsd, reading)
            : Number(leg.amount) * (leg.price_usd ? Number(leg.price_usd) * fxPerUsd : 1),
        ),
      0,
    )
}

export function monthSummary(
  row: StoreMonthRow | undefined,
  txs: readonly Transaction[],
  ids: ReadonlySet<string>,
  fxPerUsd: number,
  days: readonly BalanceDay[],
  reading?: AccountReading,
): MonthSummary | null {
  if (!row) return null
  const outflow = Math.abs(Number(row.outflow))
  const moved = Math.min(
    outflow,
    txs.filter(txIsMove).reduce((sum, tx) => sum + outOf(tx, ids, fxPerUsd, reading), 0),
  )
  const inMonth = days.filter((day) => day.date.startsWith(row.month))
  const lowest = inMonth.reduce<BalanceDay | null>((low, day) => (!low || day.value < low.value ? day : low), null)
  return { month: row.month, inflow: Math.abs(Number(row.inflow)), spent: outflow - moved, moved, lowest }
}
