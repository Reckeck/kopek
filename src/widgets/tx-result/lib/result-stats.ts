/** One operation of a result: its local day, its net money in the base currency, where it went. */
export interface ResultEntry {
  /** Local `YYYY-MM-DD`. */
  date: string
  /** In minus out in the base currency; `null` when a leg has no price (left out of the sums). */
  value: number | null
  /** The other side (`Яндекс Go`), else the wallet; empty when nothing names it. */
  where: string
}

export interface ResultMonth {
  /** `YYYY-MM`. */
  key: string
  /** Net of the month's operations. */
  total: number
  count: number
}

export interface ResultStats {
  count: number
  /** Net of every priced operation. */
  sum: number
  /** `sum` per operation and per month of the period. */
  perOp: number
  perMonth: number
  /** Every month of the period in order, empty ones too: the chart's bars. */
  months: ResultMonth[]
  /** The operation that moved the most money, either way. */
  largest: { value: number; date: string } | null
  /** Where the operations went most often (`Яндекс Go · 39 раз`). */
  frequent: { label: string; count: number } | null
}

/** `YYYY-MM` keys from `from` to `to`, both included. */
export function monthKeys(from: string, to: string): string[] {
  const keys: string[] = []
  let [year, month] = from.split('-').map(Number)
  const [endYear, endMonth] = to.split('-').map(Number)
  while (year < endYear || (year === endYear && month <= endMonth)) {
    keys.push(`${year}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
    if (keys.length > 1200) break
  }
  return keys
}

/**
 * The figures of a filter result (boards 409005, 409535): the count, the net and its averages, a bar per
 * month of the period (`range`, else from the first operation's month to the last one's), the largest
 * operation and the most frequent place.
 */
export function resultStats(entries: ResultEntry[], range: { from: string; to: string } | null): ResultStats {
  const dates = entries.map((entry) => entry.date.slice(0, 7)).sort()
  const from = range?.from ?? dates[0]
  const to = range?.to ?? dates.at(-1)
  const byMonth = new Map(
    (from && to && from <= to ? monthKeys(from, to) : []).map((key) => [key, { key, total: 0, count: 0 }]),
  )
  let sum = 0
  let largest: ResultStats['largest'] = null
  const places = new Map<string, number>()
  for (const entry of entries) {
    const month = byMonth.get(entry.date.slice(0, 7))
    if (month) month.count += 1
    if (entry.where) places.set(entry.where, (places.get(entry.where) ?? 0) + 1)
    if (entry.value === null) continue
    sum += entry.value
    if (month) month.total += entry.value
    if (!largest || Math.abs(entry.value) > Math.abs(largest.value)) largest = { value: entry.value, date: entry.date }
  }
  let frequent: ResultStats['frequent'] = null
  for (const [label, count] of places) if (!frequent || count > frequent.count) frequent = { label, count }
  const months = [...byMonth.values()]
  return {
    count: entries.length,
    sum,
    perOp: entries.length ? sum / entries.length : 0,
    perMonth: months.length ? sum / months.length : 0,
    months,
    largest,
    frequent,
  }
}
