/**
 * Q110: the day the bank pays a deposit's interest (`DepositTerms.interest_day`): a day number 1–31 (a shorter month
 * pays on its last day), the opening day's number, or the month's last day; unset — the 1st, for the month before.
 * The core books a payout on that day for the days from the previous payout up to the day before.
 */
export type InterestDayChoice = 'opening' | 'last_day'

/** The day number the picker's grid marks, or `null` for a special choice. */
export function interestDayNumber(value: InterestDay | null | undefined): number | null {
  if (!value) return 1
  return typeof value === 'object' ? value.day : null
}

/** The special choice the value is, if any. */
export function interestDayChoice(value: InterestDay | null | undefined): InterestDayChoice | null {
  return value === 'opening' || value === 'last_day' ? value : null
}

/** A picked day number as the core keeps it: the 1st is the default, so it clears the field. */
export function interestDayOf(day: number | null): InterestDay | null {
  return day && day !== 1 ? { day } : null
}

/** `YYYY-MM` of the month a payout booked on `date` (`YYYY-MM-DD`) is for: the month of the day before it. */
export function interestMonth(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number)
  const before = new Date(Date.UTC(year, month - 1, day - 1))
  return `${before.getUTCFullYear()}-${String(before.getUTCMonth() + 1).padStart(2, '0')}`
}

/** How far the bank's sum is from the app's, in whole percent (negative: the bank paid less); `null` when it matched. */
export function interestGap(booked: string, real: string): number | null {
  const planned = Number(booked)
  const paid = Number(real)
  if (!(planned > 0) || !Number.isFinite(paid)) return null
  const gap = Math.round(((paid - planned) / planned) * 100)
  return gap === 0 ? null : gap
}
