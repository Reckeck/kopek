import { MAX_PERIOD_DAYS } from '@/shared/lib/limits'

/**
 * Operation periods as the core's normal forms (spec op-period P2, redesign-b B5): pure functions on plain
 * `YYYY-MM-DD` days, inclusive. The pickers build normal forms, so only a `range` can fail a check.
 */

export type PeriodHalf = 'first' | 'second'
/** Why a period cannot be saved, as the field message key under `period.error.*`. */
export type PeriodProblem = 'badDate' | 'endBeforeStart' | 'tooLong' | 'notNormal'

const DAY_MS = 86_400_000
const pad = (value: number) => String(value).padStart(2, '0')
const toDay = (stamp: Date) => `${stamp.getUTCFullYear()}-${pad(stamp.getUTCMonth() + 1)}-${pad(stamp.getUTCDate())}`
const fromDay = (raw: string) => new Date(`${raw}T00:00:00Z`)
const dayOf = (year: number, month: number, date: number) => toDay(new Date(Date.UTC(year, month, date)))

/** True for a real calendar day written `YYYY-MM-DD`. */
export function isPeriodDay(raw: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(fromDay(raw).getTime()) && toDay(fromDay(raw)) === raw
}

/** Days of `start..end`, both ends counted. */
export function periodDays(start: string, end: string): number {
  return Math.round((fromDay(end).getTime() - fromDay(start).getTime()) / DAY_MS) + 1
}

/** The month `day` is in, `delta` months away. */
export function monthPeriod(day: string, delta = 0): OpPeriod {
  const stamp = fromDay(day)
  const year = stamp.getUTCFullYear()
  const month = stamp.getUTCMonth() + delta
  return { kind: 'month', start: dayOf(year, month, 1), end: dayOf(year, month + 1, 0) }
}

/** A half of the month `day` is in: 1..15 or 16..last. */
export function halfPeriod(day: string, half: PeriodHalf): OpPeriod {
  const month = monthPeriod(day)
  const middle = `${day.slice(0, 7)}-15`
  return half === 'first'
    ? { kind: 'half', start: month.start, end: middle }
    : { kind: 'half', start: `${day.slice(0, 7)}-16`, end: month.end }
}

/** The quarter `day` is in: Jan-Mar, Apr-Jun, Jul-Sep or Oct-Dec. */
export function quarterPeriod(day: string): OpPeriod {
  const stamp = fromDay(day)
  const first = Math.floor(stamp.getUTCMonth() / 3) * 3
  return {
    kind: 'quarter',
    start: dayOf(stamp.getUTCFullYear(), first, 1),
    end: dayOf(stamp.getUTCFullYear(), first + 3, 0),
  }
}

/** The calendar year `day` is in. */
export function yearPeriod(day: string): OpPeriod {
  const year = day.slice(0, 4)
  return { kind: 'year', start: `${year}-01-01`, end: `${year}-12-31` }
}

/** The half `day` falls in. */
export const halfOf = (day: string): PeriodHalf => (Number(day.slice(8, 10)) > 15 ? 'second' : 'first')

/** The normal form a period of `kind` takes around `day` (a `range` is the day itself). */
export function periodOfKind(kind: PeriodKind, day: string): OpPeriod {
  if (kind === 'half') return halfPeriod(day, halfOf(day))
  if (kind === 'quarter') return quarterPeriod(day)
  if (kind === 'year') return yearPeriod(day)
  if (kind === 'range') return { kind: 'range', start: day, end: day }
  return monthPeriod(day)
}

const sameBounds = (left: OpPeriod, right: OpPeriod) => left.start === right.start && left.end === right.end

/** What stops the period from being saved (core P2), or `null` when it is a normal form. */
export function periodProblem(period: OpPeriod): PeriodProblem | null {
  if (!isPeriodDay(period.start) || !isPeriodDay(period.end)) return 'badDate'
  if (period.end < period.start) return 'endBeforeStart'
  if (period.kind === 'range') return periodDays(period.start, period.end) > MAX_PERIOD_DAYS ? 'tooLong' : null
  const expected =
    period.kind === 'half' ? halfPeriod(period.start, halfOf(period.start)) : periodOfKind(period.kind, period.start)
  return sameBounds(expected, period) ? null : 'notNormal'
}

/** The core's P2: the period is one of the normal forms. */
export const isNormalPeriod = (period: OpPeriod) => periodProblem(period) === null

/** `YYYY-MM` keys of the months the period touches, oldest first. */
export function periodMonths(period: OpPeriod): string[] {
  const months: string[] = []
  if (!isPeriodDay(period.start) || !isPeriodDay(period.end) || period.end < period.start) return months
  for (let first = monthPeriod(period.start).start; first <= period.end; first = monthPeriod(first, 1).start)
    months.push(first.slice(0, 7))
  return months
}

/** The period covers more than one month: the budget counts it whole in the month of the money date (B7). */
export const spansMonths = (period: OpPeriod | null | undefined) => Boolean(period && periodMonths(period).length > 1)

/** Two periods name the same days. */
export const samePeriod = (left: OpPeriod | null | undefined, right: OpPeriod | null | undefined) =>
  left === right || Boolean(left && right && left.kind === right.kind && sameBounds(left, right))
