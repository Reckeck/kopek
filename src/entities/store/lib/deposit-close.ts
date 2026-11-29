import { pluralForm } from '@/shared/lib/format'

/**
 * «Закрывается» of a term deposit (owner Q95): the core keeps the term in whole months from «Открыт»
 * (`DepositTerms.term_months`), the form shows it as the day the deposit closes. A day that is not a whole number of
 * months away is rounded to the nearer whole month.
 */

type Translate = (key: string, params?: Record<string, unknown>) => string

const MONTHS_IN_YEAR = 12
/** The term a new deposit starts with. */
export const DEFAULT_TERM_MONTHS = 12
/** The quick terms of the calendar. */
export const QUICK_TERMS = [3, 6, 12, 24] as const

const parts = (day: string) => day.split('-').map(Number) as [number, number, number]
const pad = (value: number) => String(value).padStart(2, '0')
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** `day` (`YYYY-MM-DD`) `months` later; the 31st becomes the last day of a shorter month. */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = parts(day)
  const index = year * MONTHS_IN_YEAR + (month - 1) + months
  const nextYear = Math.floor(index / MONTHS_IN_YEAR)
  const nextMonth = (index % MONTHS_IN_YEAR) + 1
  return `${nextYear}-${pad(nextMonth)}-${pad(Math.min(date, daysIn(nextYear, nextMonth)))}`
}

const dayNumber = (day: string) => {
  const [year, month, date] = parts(day)
  return Date.UTC(year, month - 1, date) / 86_400_000
}

/** The whole months from `opened` to `closes`, the nearer one when the day falls between two; at least 1. */
export function termMonthsBetween(opened: string, closes: string): number {
  const [fromYear, fromMonth] = parts(opened)
  const [toYear, toMonth] = parts(closes)
  const rough = (toYear - fromYear) * MONTHS_IN_YEAR + (toMonth - fromMonth)
  const candidates = [rough - 1, rough, rough + 1].filter((months) => months >= 1)
  const target = dayNumber(closes)
  const nearest = candidates.reduce(
    (best, months) =>
      Math.abs(dayNumber(addMonths(opened, months)) - target) < Math.abs(dayNumber(addMonths(opened, best)) - target)
        ? months
        : best,
    candidates[0] ?? 1,
  )
  return Math.max(1, nearest)
}

/** `через 12 мес.`, `через 1 год 3 мес.`. */
export function termInText(months: number, t: Translate, locale: string): string {
  const years = Math.floor(months / MONTHS_IN_YEAR)
  const rest = months % MONTHS_IN_YEAR
  const words: string[] = []
  if (years) words.push(t(`invest.yearsN.${pluralForm(years, locale)}`, { n: years }))
  if (rest || !years) words.push(t('invest.monthsN', { n: rest }))
  return t('depositClose.in', { term: words.join(' ') })
}
