/**
 * The figures of a category's screen (phone 475463, desktop 476072): what the month spent day by day, where it was
 * spent, and how the last six months went against the limit.
 */

/** How many months «Полгода» shows, the running one last. */
export const CATEGORY_MONTHS = 6
/** How many places «Где» lists; «6 мест ›» names them all. */
export const CATEGORY_PLACES = 3

/** A payment of the category, as the screen weighs it: its day, the side it paid and a comparable size. */
export interface CategorySpend {
  date: string
  place: string | null
  /** The payment in one currency (USD by its price stamp), only to share the month's total out; a refund is negative. */
  weight: number
  /** The card purchase behind it: it is not in the journal, its place opens its card. */
  purchaseId?: string
}

/** A day of the month on the burn-up: the running total spent up to and including it. */
export interface CategoryDay {
  date: string
  spent: number
}

/** A place of «Где»: the other side of the payments, how many there were, their share of the month's total. */
export interface CategoryPlace {
  label: string
  count: number
  amount: number
  /** The latest card purchase of a place the journal has nothing of; `null` — the place opens in the journal. */
  purchaseId: string | null
}

/** A month of «Полгода»: its key and what the category spent in it. */
export interface CategoryMonth {
  key: string
  spent: number
}

/**
 * The payments of `txs` that spend in `category` or one of its `children` (a parent counts its subcategories), weighed
 * in USD (the amount itself when there is no price).
 */
export function categorySpends(
  txs: readonly Transaction[],
  category: string,
  placeOf: (side: AccountRef) => string,
  children: readonly string[] = [],
): CategorySpend[] {
  return txs.flatMap((tx) => {
    if (!('payment' in tx)) return []
    const payment = tx.payment
    if (!payment.meta.categories.some((key) => key === category || children.includes(key))) return []
    const amount = Math.abs(Number(payment.amount))
    const price = payment.price.price_usd === null ? 1 : Number(payment.price.price_usd)
    return [
      {
        date: localDate(payment.meta.timestamp),
        place: payment.to ? placeOf(payment.to) : null,
        weight: amount * price,
      },
    ]
  })
}

/** The card purchases of the category, weighed by `toUsd` of what the budget counts for each; one without a price is left out. */
export function purchaseSpends(
  purchases: readonly CardPurchaseRow[],
  toUsd: (amount: number, currency: string) => number | null,
): CategorySpend[] {
  return purchases.flatMap((purchase) => {
    const weight = purchase.value === undefined ? null : toUsd(Number(purchase.value), purchase.currency)
    if (weight === null) return []
    const place = purchase.shop?.trim() || null
    return [{ date: purchase.day, place, weight, purchaseId: purchase.event_id }]
  })
}

/** How much of `total` one unit of weight is; 0 when the two do not go the same way. */
function scaleOf(spends: readonly CategorySpend[], total: number): number {
  const weight = spends.reduce((sum, spend) => sum + spend.weight, 0)
  return weight * total > 0 ? total / weight : 0
}

/** The local day `YYYY-MM-DD` of an RFC3339 moment. */
function localDate(iso: string): string {
  const moment = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`
}

/**
 * The running total of the month up to `today` (`month` is `YYYY-MM`, `days` its length): the payments' weights spread
 * so the last day lands on `total`, the month's spending as the limit counts it in its own currency.
 */
export function burnUp(
  spends: readonly CategorySpend[],
  month: string,
  days: number,
  today: string,
  total: number,
): CategoryDay[] {
  const scale = scaleOf(spends, total)
  const out: CategoryDay[] = []
  let running = 0
  for (let day = 1; day <= days; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`
    if (date > today) break
    running += spends.filter((spend) => spend.date === date).reduce((sum, spend) => sum + spend.weight * scale, 0)
    out.push({ date, spent: running })
  }
  return out
}

/** The day the running total first went over `limit` («лимит пройден 16-го»); `null` while it has not. */
export function limitCrossed(days: readonly CategoryDay[], limit: number | null): CategoryDay | null {
  if (limit === null) return null
  return days.find((day) => day.spent > limit) ?? null
}

/**
 * «Где»: the payments grouped by the side they paid, the month's `total` shared by weight, biggest first. A place that
 * gave back as much as it took is left out; a refund lowers its place and is not one more visit.
 */
export function categoryPlaces(spends: readonly CategorySpend[], total: number): CategoryPlace[] {
  const scale = scaleOf(spends, total)
  const byPlace = new Map<string, CategoryPlace>()
  for (const spend of spends) {
    if (!spend.place) continue
    const place = byPlace.get(spend.place) ?? {
      label: spend.place,
      count: 0,
      amount: 0,
      purchaseId: spend.purchaseId ?? null,
    }
    if (spend.weight > 0) place.count += 1
    if (!spend.purchaseId) place.purchaseId = null
    place.amount += spend.weight * scale
    byPlace.set(spend.place, place)
  }
  return [...byPlace.values()]
    .filter((place) => place.amount > 0 || (place.amount === 0 && scale === 0 && place.count > 0))
    .sort((left, right) => right.amount - left.amount)
}

/** The category's row of a categories report: what it spent in each of the report's months, oldest first. */
export function categoryMonths(report: CategoriesReport | null | undefined, category: string): CategoryMonth[] {
  if (!report) return []
  const row = report.groups.flatMap((group) => group.rows).find((candidate) => candidate.key === category)
  return report.meta.months.map((key, index) => ({ key, spent: Number(row?.cells[index] ?? 0) }))
}

/** «в среднем 8 900 ₽ · лимит превышен 3 раза из 6»: the mean of the months and how many went over `limit`. */
export function monthsSummary(
  months: readonly CategoryMonth[],
  limit: number | null,
): { average: number; over: number } {
  const average = months.length ? months.reduce((sum, month) => sum + month.spent, 0) / months.length : 0
  const over = limit === null ? 0 : months.filter((month) => month.spent > limit).length
  return { average, over }
}

/** «+23 % к октябрю»: the change of a month against the one before it, percent; `null` when that one spent nothing. */
export function monthChange(months: readonly CategoryMonth[], index: number): number | null {
  const before = months[index - 1]?.spent ?? 0
  const month = months[index]
  if (!month || before <= 0) return null
  return Math.round(((month.spent - before) / before) * 100)
}
