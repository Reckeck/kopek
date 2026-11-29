/**
 * «Ещё в ноябре −60 900 ₽ и +30 000 ₽ · 4 платежа и аванс до 30 ноября» (boards 481915, 478478): what the regular
 * payments still move this month, from `today` on, out and in apart.
 */
export interface MonthAhead {
  /** Money going out, a negative sum (or 0). */
  out: number
  /** Money coming in, a positive sum (or 0). */
  in: number
  payments: number
  incomes: number
}

/** The kinds of the calendar's planned items that move money on their own. */
const MONEY_KINDS: ReadonlySet<UpcomingKind> = new Set(['automation', 'housing', 'loan_payment'])

/** The planned items of the month that move money, from `today` (`YYYY-MM-DD`) on, by date. */
export function plannedFrom(items: readonly UpcomingItem[], today: string): UpcomingItem[] {
  return items
    .filter((item) => MONEY_KINDS.has(item.kind) && item.amount !== null && item.date >= today)
    .sort((left, right) => left.date.localeCompare(right.date))
}

export function monthAhead(items: readonly UpcomingItem[], today: string): MonthAhead {
  const ahead: MonthAhead = { out: 0, in: 0, payments: 0, incomes: 0 }
  for (const item of plannedFrom(items, today)) {
    const amount = Number(item.amount)
    if (!Number.isFinite(amount) || amount === 0) continue
    if (amount < 0) {
      ahead.out += amount
      ahead.payments += 1
    } else {
      ahead.in += amount
      ahead.incomes += 1
    }
  }
  return ahead
}

/** The day of the month (`YYYY-MM-DD`) → the signed sum planned on it. */
export function sumsByDay(items: readonly UpcomingItem[]): Map<string, number> {
  const sums = new Map<string, number>()
  for (const item of items) {
    if (!MONEY_KINDS.has(item.kind) || item.amount === null) continue
    sums.set(item.date, (sums.get(item.date) ?? 0) + Number(item.amount))
  }
  return sums
}
