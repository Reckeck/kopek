/** A day of the month as the pace screen reads it (`CalendarDay` with numbers). */
export interface PaceSourceDay {
  date: string
  /** Mandatory and everyday spending. */
  spent: number
  /** Everyday spending only. */
  daily: number
  left: number | null
  perDayLeft: number | null
  forecast: boolean
  leadCategory: string | null
}

/** «Если тратить иначе» (boards 475205, 996696): spend `perDay` a day to the month's end, and `end` is left after it. */
export interface PaceScenario {
  kind: 'even' | 'recent' | 'thrifty'
  perDay: number
  /** How many lived days the «как последние N дней» rate is the mean of. */
  days?: number
  end: number
}

/** A numbered mark on the line: a day of mandatory spending (rent, utilities), with its sum and category. */
export interface PaceMarker {
  index: number
  date: string
  amount: number
  category: string | null
}

/** How many lived days «как последние N дней» looks back over. */
export const RECENT_DAYS = 7
/** How many mandatory payments the chart numbers, biggest first. */
export const MAX_MARKERS = 3
/** The thrifty scenario spends this share of the even rate. */
const THRIFTY_SHARE = 0.8

/** The days already lived: not a forecast, up to and including today. */
export function livedDays(days: readonly PaceSourceDay[]): PaceSourceDay[] {
  return days.filter((day) => !day.forecast)
}

/** Down to two significant digits: 1 520 → 1 500, 22.4 → 22. */
export function roundDown(value: number): number {
  if (value <= 0) return 0
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1)
  return Math.floor(value / step) * step
}

/**
 * The three ways to finish the month: the even rate that ends at zero, the rate of the last lived days, and a thrifty
 * one a fifth under the even rate. `null` without an allowance (no `left`) or on the month's last day.
 */
export function paceScenarios(days: readonly PaceSourceDay[]): PaceScenario[] | null {
  const lived = livedDays(days)
  const today = lived.at(-1)
  if (!today || today.left === null) return null
  const ahead = days.length - lived.length
  if (ahead <= 0) return null
  const left = today.left
  const even = today.perDayLeft ?? left / ahead
  const recent = lived.slice(-RECENT_DAYS)
  const recentRate = recent.reduce((sum, day) => sum + day.daily, 0) / recent.length
  const thrifty = roundDown(even * THRIFTY_SHARE)
  const endWith = (perDay: number) => left - perDay * ahead
  return [
    { kind: 'even', perDay: even, end: endWith(even) },
    { kind: 'recent', perDay: recentRate, days: recent.length, end: endWith(recentRate) },
    { kind: 'thrifty', perDay: thrifty, end: endWith(thrifty) },
  ]
}

/** The lived days of mandatory spending (`spent` over `daily`), the biggest `MAX_MARKERS`, numbered in date order. */
export function paceMarkers(days: readonly PaceSourceDay[]): PaceMarker[] {
  return livedDays(days)
    .map((day) => ({ date: day.date, amount: day.spent - day.daily, category: day.leadCategory }))
    .filter((day) => day.amount > 0)
    .sort((left, right) => right.amount - left.amount)
    .slice(0, MAX_MARKERS)
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((day, position) => ({ index: position + 1, ...day }))
}

/** «самый дорогой день — 1 ноября, 15 000 ₽»: the lived day that spent most; `null` while nothing is spent. */
export function priciestDay(days: readonly PaceSourceDay[]): { date: string; spent: number } | null {
  const top = livedDays(days).reduce<PaceSourceDay | null>(
    (best, day) => (!best || day.spent > best.spent ? day : best),
    null,
  )
  return top && top.spent > 0 ? { date: top.date, spent: top.spent } : null
}

/** `CalendarDay` → the numbers the screen works with. */
export function toPaceDay(day: CalendarDay): PaceSourceDay {
  return {
    date: day.date,
    spent: Number(day.spent),
    daily: Number(day.daily),
    left: day.left === null ? null : Number(day.left),
    perDayLeft: day.per_day_left === null ? null : Number(day.per_day_left),
    forecast: day.forecast,
    leadCategory: day.lead_category,
  }
}
