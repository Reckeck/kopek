import {
  type CurrencySum,
  addSums,
  nativeLegs,
  nativePurchase,
  purchaseNetBase,
  totalSums as currencySums,
  txNetBase,
} from '@/entities/transaction'
import { localDay } from '@/shared/lib/drill'

import type { FeedEntry } from './feed-entries'

export interface FeedTotal {
  /** Net money in the base currency: what came in minus what went out. */
  amount: number
  /** Some operation had no price: the base total leaves it out. */
  partial: boolean
  /** The same net per currency, in that currency's own units: no price needed. Base currency first, then by size. */
  currencies: CurrencySum[]
}

/** What one entry adds to a total: its value in the base currency (`null` — no price) and its moves in own units. */
export interface EntryFigures {
  base: number | null
  native: CurrencySum[]
}

export interface FeedDay {
  /** Local `YYYY-MM-DD`. */
  date: string
  rows: FeedEntry[]
  /** The whole day's total; `null` while the feed has not loaded the day to its end. */
  total: FeedTotal | null
  /** The month this day opens, in a feed that spans months: its key `YYYY-MM` and its total (same rule). */
  month: { key: string; total: FeedTotal | null } | null
}

export type EntryNet = (entry: FeedEntry) => EntryFigures

/**
 * How a feed counts an entry: an operation at its recorded price (base) and by its legs (own units), a purchase by
 * what the core values it at in the base currency and by its own price.
 */
export function entryNet(options: {
  fxPerUsd: number
  rootOf: (storeId: string) => string
  storeId?: string | null
  baseCurrency?: string | null
}): EntryNet {
  const storeId = options.storeId ?? null
  return (entry) =>
    entry.kind === 'tx'
      ? {
          base: txNetBase(entry.tx, options.fxPerUsd, options.rootOf, storeId),
          native: nativeLegs(entry.tx, options.rootOf, storeId),
        }
      : {
          base: purchaseNetBase(entry.purchase),
          native: nativePurchase(entry.purchase, options.baseCurrency ?? null),
        }
}

/**
 * What a header shows when it is not the plain base total: one sum per currency (base first, then by size), or `null`
 * for a total that is empty or all in the base currency — that one is the base total, with its `*`.
 */
export const totalSums = (total: FeedTotal, baseCurrency: string): CurrencySum[] | null =>
  currencySums(total.currencies, baseCurrency)

interface Span {
  key: string
  rows: FeedEntry[]
  total: FeedTotal
  /** How many days a month holds. */
  days: number
}

const grow = (total: FeedTotal, figures: EntryFigures): FeedTotal => ({
  amount: figures.base === null ? total.amount : total.amount + figures.base,
  partial: total.partial || figures.base === null,
  currencies: addSums(total.currencies, figures.native),
})

function spansOf(loaded: readonly FeedEntry[], net: EntryNet): { days: Span[]; months: Span[] } {
  const days: Span[] = []
  const months: Span[] = []
  const open = (list: Span[], key: string): Span => {
    const last = list.at(-1)
    if (last?.key === key) return last
    const span: Span = { key, rows: [], total: { amount: 0, partial: false, currencies: [] }, days: 0 }
    list.push(span)
    return span
  }
  for (const entry of loaded) {
    const date = localDay(new Date(entry.time).toISOString())
    const month = open(months, date.slice(0, 7))
    if (days.at(-1)?.key !== date) month.days += 1
    const day = open(days, date)
    const value = net(entry)
    day.rows.push(entry)
    day.total = grow(day.total, value)
    month.total = grow(month.total, value)
  }
  return { days, months }
}

/**
 * The feed's rows under day headers (budget rework, W1b). `shown` rows of `loaded` are drawn; a total counts the
 * whole day (or month) and not only the rows on screen, so it is given only when the day is loaded to its end: every
 * day but the last loaded one, and that one too once `loaded` is all `count` rows. A month header stands before the
 * first day of each month when the drawn rows span more than one — unless the month is a single day.
 */
export function feedDays(loaded: readonly FeedEntry[], shown: number, count: number, net: EntryNet): FeedDay[] {
  const { days, months } = spansOf(loaded, net)
  const whole = loaded.length >= count
  const out: FeedDay[] = []
  let left = Math.min(shown, loaded.length)
  for (const [at, day] of days.entries()) {
    if (left <= 0) break
    const rows = day.rows.slice(0, left)
    left -= rows.length
    out.push({ date: day.key, rows, total: whole || at < days.length - 1 ? day.total : null, month: null })
  }
  if (new Set(out.map((day) => day.date.slice(0, 7))).size < 2) return out
  let open = ''
  let place = -1
  for (const day of out) {
    const key = day.date.slice(0, 7)
    if (key === open) continue
    open = key
    place = months.findIndex((month, index) => index > place && month.key === key)
    const month = months[place]
    // A month that is one day says nothing its day does not: no header, the day's own stands.
    if (!month || month.days < 2) continue
    day.month = { key, total: whole || place < months.length - 1 ? month.total : null }
  }
  return out
}
