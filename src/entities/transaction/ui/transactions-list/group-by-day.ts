import { txIsInternal, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'

import { type CurrencySum, addSums, nativeLegs, nativePurchase } from '../../lib/currency-sums'
import { type ListEntry, purchaseNetBase, txEntry } from '../../lib/list-entry'

export interface TxDay {
  /** Local `YYYY-MM-DD`. */
  date: string
  /** The day's operations of the vault. */
  txs: Transaction[]
  /** The day's rows: the operations and the card purchases among them, in the list's order. */
  entries: ListEntry[]
  /** Net money of the day in the base currency: what came in minus what went out. */
  totalBase: number
  /** Some leg had no price: the total leaves it out. */
  partial: boolean
  /** The same net per currency in its own units (needs no price), in the order the money came; see `totalSums`. */
  currencies: CurrencySum[]
}

/** Local calendar day of an RFC3339 moment. */
function localDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Consecutive transactions of one local day, newest day first as the list
 * comes. A leg is valued at its recorded USD price times `fxPerUsd`; a move
 * between the user's own wallets is neither in nor out and is left out.
 * `storeId` counts only that wallet's side.
 */
export function groupByDay(
  txs: Transaction[],
  fxPerUsd: number,
  rootOf: (storeId: string) => string,
  storeId: string | null = null,
): TxDay[] {
  return groupEntriesByDay(txs.map(txEntry), fxPerUsd, rootOf, storeId)
}

/** The same over rows that hold card purchases too: a purchase counts what the core values it at in the base currency. */
export function groupEntriesByDay(
  entries: readonly ListEntry[],
  fxPerUsd: number,
  rootOf: (storeId: string) => string,
  storeId: string | null = null,
  baseCurrency: string | null = null,
): TxDay[] {
  const days: TxDay[] = []
  for (const entry of entries) {
    const date = localDay(entry.kind === 'tx' ? txMeta(entry.tx).timestamp : entry.purchase.time)
    let day = days.at(-1)
    if (!day || day.date !== date) {
      day = { date, txs: [], entries: [], totalBase: 0, partial: false, currencies: [] }
      days.push(day)
    }
    day.entries.push(entry)
    if (entry.kind === 'tx') day.txs.push(entry.tx)
    const net = entry.kind === 'tx' ? txNetBase(entry.tx, fxPerUsd, rootOf, storeId) : purchaseNetBase(entry.purchase)
    if (net === null) day.partial = true
    else day.totalBase += net
    day.currencies = addSums(
      day.currencies,
      entry.kind === 'tx' ? nativeLegs(entry.tx, rootOf, storeId) : nativePurchase(entry.purchase, baseCurrency),
    )
  }
  return days
}

/**
 * One transaction's net money in the base currency: in minus out, `0` for a move between own wallets,
 * `null` when a leg has no price (half a conversion would read as income or spending: it counts whole
 * or not at all).
 */
export function txNetBase(
  tx: Transaction,
  fxPerUsd: number,
  rootOf: (storeId: string) => string,
  storeId: string | null = null,
): number | null {
  if (txIsInternal(tx, rootOf)) return 0
  const legs = txPrincipalLegs(tx).filter((leg) => !storeId || leg.store_id === storeId)
  if (legs.some((leg) => !leg.price_usd)) return null
  return legs.reduce((sum, leg) => sum + Number(leg.amount) * Number(leg.price_usd) * fxPerUsd, 0)
}

/** Days of one calendar month folded into one group (a result by month, board 409005): `date` is `YYYY-MM`. */
export function groupByMonth(days: TxDay[]): TxDay[] {
  const months: TxDay[] = []
  for (const day of days) {
    const key = day.date.slice(0, 7)
    const month = months.at(-1)
    if (month && month.date === key) {
      month.txs.push(...day.txs)
      month.entries.push(...day.entries)
      month.totalBase += day.totalBase
      month.partial ||= day.partial
      month.currencies = addSums(month.currencies, day.currencies)
    } else
      months.push({ ...day, date: key, txs: [...day.txs], entries: [...day.entries], currencies: [...day.currencies] })
  }
  return months
}
