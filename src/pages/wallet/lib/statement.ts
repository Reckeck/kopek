import { txMeta, txPrincipalLegs } from '@/shared/lib/transactions'

import { type AccountReading, readingLegValue } from './account-reading'

/** What the statement's «Все операции» chip keeps (board 442759). */
export const STATEMENT_KINDS = ['all', 'in', 'out'] as const
export type StatementKind = (typeof STATEMENT_KINDS)[number]

export interface StatementDay {
  /** `YYYY-MM-DD`. */
  date: string
  /** What the account (with its sub-accounts) gained or lost that day, in the base currency (or the reading's, Q72). */
  total: number
  txs: Transaction[]
}

/**
 * The signed base value an operation moved on the account and its sub-accounts (`ids`); a move between
 * them nets to nothing. A leg without a price is taken as already in the base currency. With a `reading` in the
 * account's own currency (Q72) a leg in it counts at its own amount.
 */
export function accountFlow(
  tx: Transaction,
  ids: ReadonlySet<string>,
  fxPerUsd: number,
  reading?: AccountReading,
): number {
  return txPrincipalLegs(tx)
    .filter((leg) => ids.has(leg.store_id))
    .reduce(
      (sum, leg) =>
        sum +
        (reading
          ? readingLegValue(leg, fxPerUsd, reading)
          : Number(leg.amount) * (leg.price_usd ? Number(leg.price_usd) * fxPerUsd : 1)),
      0,
    )
}

/** The month's operations by day, newest first, kept to `kind` by the sign of what they moved. */
export function statementDays(
  txs: readonly Transaction[],
  ids: ReadonlySet<string>,
  fxPerUsd: number,
  kind: StatementKind,
  reading?: AccountReading,
): StatementDay[] {
  const days = new Map<string, StatementDay>()
  for (const tx of txs) {
    const flow = accountFlow(tx, ids, fxPerUsd, reading)
    if ((kind === 'in' && flow <= 0) || (kind === 'out' && flow >= 0)) continue
    const date = txMeta(tx).timestamp.slice(0, 10)
    const day = days.get(date) ?? { date, total: 0, txs: [] }
    day.total += flow
    day.txs.push(tx)
    days.set(date, day)
  }
  return [...days.values()].sort((left, right) => right.date.localeCompare(left.date))
}

/** What the months added to the account: inflow less outflow over them all. */
export function monthsNet(rows: readonly StoreMonthRow[]): number {
  return rows.reduce((sum, row) => sum + Math.abs(Number(row.inflow)) - Math.abs(Number(row.outflow)), 0)
}
