/** The core's `interest_between` for the mock: interest by the day, on the money that was there, at that day's rate. */

import { txLegs, txMeta } from '@/shared/lib/transactions'

export const mockIsoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** The user's day of a moment; a bare `YYYY-MM-DD` keeps the day it names. */
const dayOf = (timestamp: string) => (timestamp.length <= 10 ? timestamp : mockIsoDay(new Date(timestamp)))

const daysInYear = (year: number) => (new Date(year, 1, 29).getMonth() === 1 ? 366 : 365)

/** The rate in force on `day`, percent; none before the first one. */
function rateOn(rates: readonly RatePeriod[], day: string): number {
  const current = rates
    .filter((period) => period.from <= day)
    .sort((left, right) => left.from.localeCompare(right.from))
  return Number(current.at(-1)?.rate ?? 0)
}

/**
 * Interest earned on `[from, to]` (`YYYY-MM-DD`): each day's closing balance of `symbol` on the account at that day's
 * rate. A day before the money came or before the first rate earns nothing.
 */
export function mockInterestBetween(
  transactions: readonly Transaction[],
  account: { storeId: string; symbol: string; rates: readonly RatePeriod[] },
  from: string,
  to: string,
): number {
  const moves = new Map<string, number>()
  let balance = 0
  for (const tx of transactions) {
    const day = dayOf(txMeta(tx).timestamp)
    for (const leg of txLegs(tx)) {
      if (leg.store_id !== account.storeId || leg.asset.symbol.toUpperCase() !== account.symbol.toUpperCase()) continue
      if (day < from) balance += Number(leg.amount)
      else if (day <= to) moves.set(day, (moves.get(day) ?? 0) + Number(leg.amount))
    }
  }
  let earned = 0
  const cursor = new Date(`${from}T12:00:00`)
  for (let day = from; day <= to; day = mockIsoDay(cursor)) {
    balance += moves.get(day) ?? 0
    if (balance > 0) earned += (balance * rateOn(account.rates, day)) / 100 / daysInYear(cursor.getFullYear())
    cursor.setDate(cursor.getDate() + 1)
  }
  return Math.round(earned * 100) / 100
}
