import type { RouteLocationRaw } from 'vue-router'

import { drillTo, lastDay, localDay } from '@/shared/lib/drill'

/** The income category the core counts as cashback (`kopek_household::loyalty::CASHBACK_CATEGORY`). */
export const CASHBACK_CATEGORY = 'cashback'

/** The report's span as the core reads it: from the first day of the month or the year, to its last day. */
export function cashbackSpan(period: 'month' | 'year', today: string): { from: string; to: string } {
  const month = today.slice(0, 7)
  const year = today.slice(0, 4)
  return period === 'year'
    ? { from: `${year}-01-01`, to: `${year}-12-31` }
    : { from: `${month}-01`, to: lastDay(month) }
}

/**
 * The operations behind the widget's two figures: cashback is income in the `cashback` category, points are top-ups
 * of the loyalty wallets — the same two the core sums in `cashback_report`.
 */
export function cashbackLinks(
  period: 'month' | 'year',
  loyaltyIds: readonly string[],
  today = localDay(new Date().toISOString()),
): { cashback: RouteLocationRaw; points: RouteLocationRaw | null } {
  const span = cashbackSpan(period, today)
  return {
    cashback: drillTo({ ...span, category: CASHBACK_CATEGORY, kinds: ['topup'] }),
    points: loyaltyIds.length ? drillTo({ ...span, storeIds: [...loyaltyIds], kinds: ['topup'] }) : null,
  }
}
