import { numberFormat } from '@/shared/lib/format'
import { shiftMonth } from '@/shared/lib/period'

import type { CalendarCell } from './month-calendar.types'

/**
 * The month calendar's arithmetic: Monday-first weeks with the neighbour months' days around the month, a day moved by
 * the arrow keys, the heat of a day's spending against its allowance, the week and month totals and the short sums.
 */

const pad = (value: number) => String(value).padStart(2, '0')
const keyOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const parse = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12)
}

/** `day` (`YYYY-MM-DD`) moved by `delta` days. */
export function addDays(day: string, delta: number): string {
  const date = parse(day)
  date.setDate(date.getDate() + delta)
  return keyOf(date)
}

/** 0 for Monday … 6 for Sunday. */
export function weekdayOf(day: string): number {
  return (parse(day).getDay() + 6) % 7
}

/** Saturday or Sunday. */
export const isWeekend = (day: string) => weekdayOf(day) >= 5

/** The month's weeks, Monday first: whole weeks, so the first and the last hold days of the neighbour months. */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1)
  let day = addDays(first, -weekdayOf(first))
  const weeks: string[][] = []
  while (day <= last) {
    weeks.push(Array.from({ length: 7 }, (_unused, index) => addDays(day, index)))
    day = addDays(day, 7)
  }
  return weeks
}

/** Where an arrow key, Home/End or PageUp/PageDown takes the focus from `day`; `null` for any other key. */
export function moveDay(day: string, key: string): string | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(day, -1)
    case 'ArrowRight':
      return addDays(day, 1)
    case 'ArrowUp':
      return addDays(day, -7)
    case 'ArrowDown':
      return addDays(day, 7)
    case 'Home':
      return addDays(day, -weekdayOf(day))
    case 'End':
      return addDays(day, 6 - weekdayOf(day))
    case 'PageUp':
    case 'PageDown': {
      const month = shiftMonth(day.slice(0, 7), key === 'PageUp' ? -1 : 1)
      const length = Number(addDays(`${shiftMonth(month, 1)}-01`, -1).slice(8))
      return `${month}-${pad(Math.min(Number(day.slice(8)), length))}`
    }
    default:
      return null
  }
}

/**
 * The fill of a day by what it spent: 0 for nothing; against the day's `allowance` 1 up to half of it, 2 up to all of
 * it, 3 over it, 4 over twice it; without an allowance by its share of the month's biggest day (`max`), 1–4.
 */
export function heatLevel(spent: number, allowance: number | null, max: number): number {
  if (spent <= 0) return 0
  if (allowance !== null && allowance > 0) {
    const ratio = spent / allowance
    if (ratio <= 0.5) return 1
    if (ratio <= 1) return 2
    return ratio <= 2 ? 3 : 4
  }
  if (max <= 0) return 0
  return Math.min(4, Math.max(1, Math.ceil((spent / max) * 4)))
}

/** The sum of the cells' figures over `days` inside `month`; planned figures count only with `planned`. */
export function totalOf(
  days: readonly string[],
  month: string,
  cells: Readonly<Record<string, CalendarCell>>,
  planned = false,
): number | null {
  let sum = 0
  let any = false
  for (const day of days) {
    const cell = cells[day]
    if (!day.startsWith(month) || cell?.value == null || (cell.planned && !planned)) continue
    sum += cell.value
    any = true
  }
  return any ? sum : null
}

/** The days from one end to the other, both included, in order. */
export function spanBetween(one: string, other: string): { from: string; to: string } {
  return one <= other ? { from: one, to: other } : { from: other, to: one }
}

/**
 * A day's money, short (board 375046): signed, thousands shortened with one decimal (`−1,2к`, `+30к`, `−800`);
 * `thousands` wraps the number in the language's mark.
 */
export function shortSum(value: number, thousands: (value: string) => string): string {
  const sign = value < 0 ? '−' : '+'
  const size = Math.abs(value)
  if (size < 1000) return `${sign}${numberFormat({ maximumFractionDigits: 0 }).format(size)}`
  return `${sign}${thousands(numberFormat({ maximumFractionDigits: 1 }).format(Math.round(size / 100) / 10))}`
}
