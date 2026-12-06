export interface RegularRow {
  item: MineItem
  day: number
  paid: boolean
}

/**
 * The month's regular payments for the menu, by day: the repeats that pay money out. Reminders, alerts, schemes and
 * incomes are not payments, so the list holds what its caption counts. A repeat whose next run is already in a later
 * month has run this month, so it is paid; one still to come this month is not.
 */
export function regularRows(items: readonly MineItem[], month: string): RegularRow[] {
  return items
    .flatMap((item) => {
      if (item.kind !== 'repeat' || !item.next_at || !(Number(item.amount) < 0)) return []
      const next = new Date(item.next_at)
      const nextMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
      return [{ item, day: next.getDate(), paid: nextMonth > month }]
    })
    .sort((left, right) => left.day - right.day)
}

export interface RegularTotal {
  count: number
  /** The payments in `currency`, added up. */
  sum: number
  /** The currency the sum is in: the page's, or the one all payments share when it is not the page's. */
  currency: string
  /** Payments in other currencies than `currency`: counted, not added. */
  other: number
}

const currencyOf = (row: RegularRow, fallback: string) => row.item.asset?.symbol ?? fallback

/**
 * «5 · 52 400»: the payments and their sum. In the page currency; when every payment is in one other
 * currency, in that one; with several currencies the others are only counted («+ …»).
 */
export function regularTotal(payments: readonly RegularRow[], currency: string): RegularTotal {
  const same = payments.filter((row) => currencyOf(row, currency).toLowerCase() === currency.toLowerCase())
  const shared = new Set(payments.map((row) => currencyOf(row, currency).toUpperCase()))
  const sole = !same.length && shared.size === 1 ? [...shared][0] : null
  const counted = sole ? payments : same
  return {
    count: payments.length,
    sum: counted.reduce((sum, row) => sum + Math.abs(Number(row.item.amount)), 0),
    currency: sole ?? currency,
    other: payments.length - counted.length,
  }
}
