import type { RouteLocationRaw } from 'vue-router'

import { shiftMonth } from '@/shared/lib/period'
import type { CalendarCell } from '@/shared/ui/month-calendar'

import { sumsByDay } from './month-ahead'

/**
 * The payments calendar (board 478478): a Monday-first month grid, the chosen day's planned items and the ones after it.
 */

const firstOf = (raw: unknown) => (Array.isArray(raw) ? raw[0] : raw)

/** The day chosen by `?day=YYYY-MM-DD` when it falls in `month` (`YYYY-MM`); none else: the panel stays closed. */
export function chosenDay(raw: unknown, month: string): string | null {
  const value = firstOf(raw)
  return typeof value === 'string' && monthDays(month).includes(value) ? value : null
}

/** How far ahead the payments calendar steps: a year. */
export const MONTHS_AHEAD = 12

/** The month shown by `?month=YYYY-MM`: from the running one up to a year ahead, else the running one. */
export function shownMonth(raw: unknown, current: string): string {
  const value = firstOf(raw)
  const valid = typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)
  return valid && value >= current && value <= shiftMonth(current, MONTHS_AHEAD) ? value : current
}

/** Every day of `month` (`YYYY-MM`), `YYYY-MM-DD`. */
export function monthDays(month: string): string[] {
  const [year, number] = month.split('-').map(Number)
  const length = new Date(year, number, 0).getDate()
  return Array.from({ length }, (_unused, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

const byMoment = (left: UpcomingItem, right: UpcomingItem) =>
  left.date.localeCompare(right.date) || left.at.localeCompare(right.at)

/** The items planned on `day`, in their order of the day. */
export function itemsOn(items: readonly UpcomingItem[], day: string): UpcomingItem[] {
  return items.filter((item) => item.date === day).sort(byMoment)
}

/** «Дальше»: the items after `day`, by date. */
export function itemsAfter(items: readonly UpcomingItem[], day: string): UpcomingItem[] {
  return items.filter((item) => item.date > day).sort(byMoment)
}

/** The days with something on the agenda but no sum to show in the cell: they get a dot. */
export function markedDays(items: readonly UpcomingItem[], sums: ReadonlyMap<string, number>): Set<string> {
  return new Set(items.filter((item) => !sums.get(item.date)).map((item) => item.date))
}

/** A cell per day of the month calendar: the signed sum planned on it, or a dot for an item without a sum. */
export function paymentCells(items: readonly UpcomingItem[]): Record<string, CalendarCell> {
  const sums = sumsByDay(items)
  const cells: Record<string, CalendarCell> = {}
  for (const [date, value] of sums) if (value) cells[date] = { value, income: value > 0 }
  for (const date of markedDays(items, sums)) cells[date] = { ...cells[date], marked: true }
  return cells
}

/** Where a row leads (way note of board 478478): a route, the card of an entity, or nowhere. */
export type PaymentTarget = { route: RouteLocationRaw } | { entity: EntityRef } | null

export function paymentTarget(item: UpcomingItem): PaymentTarget {
  switch (item.kind) {
    case 'automation':
      return { route: { name: 'automations', query: { card: item.source_id } } }
    case 'housing':
      return { route: { name: 'money-utilities' } }
    case 'loan_payment':
    case 'debt':
      return item.store_id ? { entity: { kind: 'store', id: item.store_id } } : null
    case 'reminder':
      return { route: { name: 'automations-reminders' } }
    default:
      return null
  }
}
