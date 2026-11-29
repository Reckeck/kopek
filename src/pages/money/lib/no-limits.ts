/**
 * The Budget month without limits (owner queue Q117): what the month costs a week, what the regular payments still
 * take this month, how much of the pool is gone, and the spending by category with each one's share.
 */

/** The month's spending so far, spread to a week: «≈ 23 716 ₽ в неделю»; null before any spending. */
export function weeklySpend(spent: number, day: number): number | null {
  return spent > 0 ? (spent / Math.max(1, day)) * 7 : null
}

/** How many weeks of the month are gone (at least one), for «За 4 недели». */
export function weeksGone(day: number): number {
  return Math.max(1, Math.round(day / 7))
}

/** The calendar's planned items that move money on their own. */
const MONEY_KINDS: ReadonlySet<UpcomingKind> = new Set(['automation', 'housing', 'loan_payment'])

/** «Ещё в ноябре −60 900 ₽»: what the regular payments still take from `today` (`YYYY-MM-DD`) on, a negative sum or 0. */
export function plannedOut(items: readonly Pick<UpcomingItem, 'kind' | 'amount' | 'date'>[], today: string): number {
  return items.reduce((sum, item) => {
    const amount = Number(item.amount)
    const counts = MONEY_KINDS.has(item.kind) && item.amount !== null && item.date >= today && amount < 0
    return counts && Number.isFinite(amount) ? sum + amount : sum
  }, 0)
}

/** The share of the month's pool already spent, 0..100: the pool less what is left of it. */
export function poolUsed(pool: number | null, left: number | null): number {
  if (!pool || pool <= 0 || left === null) return 0
  return Math.min(100, Math.max(0, ((pool - left) / pool) * 100))
}

/** A category's row without a limit: its month, its share of all the spending (percent) and the bar against the biggest. */
export interface SpendingRow {
  key: string
  amount: number
  share: number
  bar: number
}

export function spendingRows(categories: readonly { key: string; amount: number }[]): SpendingRow[] {
  const total = categories.reduce((sum, row) => sum + row.amount, 0)
  const biggest = Math.max(1, ...categories.map((row) => row.amount))
  return categories.map((row) => ({
    key: row.key,
    amount: row.amount,
    share: total > 0 ? Math.round((row.amount / total) * 100) : 0,
    bar: (row.amount / biggest) * 100,
  }))
}

/** This month's spending against the usual one: 10 % either way still counts as usual. */
export type UsualPace = 'more' | 'usual' | 'less'

/**
 * «Тратите больше обычного»: the month so far against the previous month to the same date (the month pace's
 * `prev_period` base). Null without a real base to compare with (a plan, nothing spent last month).
 */
export function paceVsUsual(
  spent: Pick<Comparison, 'value' | 'base' | 'base_kind'> | null | undefined,
): UsualPace | null {
  const base = Number(spent?.base ?? 0)
  if (spent?.base_kind !== 'prev_period' || !(base > 0)) return null
  const ratio = Number(spent.value) / base
  if (ratio > 1.1) return 'more'
  if (ratio < 0.9) return 'less'
  return 'usual'
}
