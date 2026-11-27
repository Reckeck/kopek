import type { RouteLocationRaw } from 'vue-router'

/**
 * The payments calendar (board 478478): a Monday-first month grid, the chosen day's planned items and the ones after it.
 */

/** The day chosen by `?day=YYYY-MM-DD` when it falls in `month` (`YYYY-MM`), else `today`. */
export function chosenDay(raw: unknown, month: string, today: string): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && monthDays(month).includes(value) ? value : today
}

/** Every day of `month` (`YYYY-MM`), `YYYY-MM-DD`. */
export function monthDays(month: string): string[] {
  const [year, number] = month.split('-').map(Number)
  const length = new Date(year, number, 0).getDate()
  return Array.from({ length }, (_unused, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

/** Empty places before the 1st of `month`, so it falls on its weekday (Monday first). */
export function leadDays(month: string): number {
  const [year, number] = month.split('-').map(Number)
  return (new Date(year, number - 1, 1).getDay() + 6) % 7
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
