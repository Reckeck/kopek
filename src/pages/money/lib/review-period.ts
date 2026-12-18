import { type MonthRange, rangeDays, shiftMonth } from '@/shared/lib/period'

/**
 * The period of «Итоги» (budget v2, S4): the calendar month, quarter or year that holds the anchor month, the
 * period before it for the comparisons, and the months the «по месяцам» rows list.
 */

export const REVIEW_PERIODS = ['month', 'quarter', 'year'] as const
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number]

/** How many months the «Месяц» chip lists in «по месяцам»: the 12 ending in the anchor. */
export const MONTH_CHIP_WINDOW = 12

const MONTHS_IN: Record<ReviewPeriod, number> = { month: 1, quarter: 3, year: 12 }

/** A period as months (`from`/`to` are `YYYY-MM`) and as days (`YYYY-MM-DD`). */
export interface ReviewRange extends MonthRange {
  firstDay: string
  lastDay: string
}

/** The kind `?period=` names; anything else (a missing or a stale value) is the month. */
export function parsePeriod(value: unknown): ReviewPeriod {
  const raw = Array.isArray(value) ? value[0] : value
  return REVIEW_PERIODS.find((kind) => kind === raw) ?? 'month'
}

function rangeOf(from: string, to: string): ReviewRange {
  const days = rangeDays({ from, to })
  return { from, to, firstDay: days.first, lastDay: days.last }
}

/** The query part that addresses `kind`: nothing for the month, so the default address stays bare. */
export function periodQuery(kind: ReviewPeriod): { period?: ReviewPeriod } {
  return kind === 'month' ? {} : { period: kind }
}

/** The last month a period has data for: its own last month, or the running one (`now`) while the period is open. */
export function readUntil(range: ReviewRange, now: string): string {
  return range.to < now ? range.to : now
}

/** The period of `kind` that holds `anchor` (`YYYY-MM`). */
export function periodRange(anchor: string, kind: ReviewPeriod): ReviewRange {
  const [year, month] = anchor.split('-').map(Number)
  const length = MONTHS_IN[kind]
  const first = Math.floor((month - 1) / length) * length + 1
  const from = `${year}-${String(first).padStart(2, '0')}`
  return rangeOf(from, shiftMonth(from, length - 1))
}

/** The period right before the one that holds `anchor`: last month, last quarter, last year. */
export function previousRange(anchor: string, kind: ReviewPeriod): ReviewRange {
  const current = periodRange(anchor, kind)
  return periodRange(shiftMonth(current.from, -1), kind)
}

/** The months of «по месяцам», oldest first: the 12 ending in the anchor for a month, else the months of the period. */
export function monthsOfReview(anchor: string, kind: ReviewPeriod): string[] {
  if (kind === 'month')
    return Array.from({ length: MONTH_CHIP_WINDOW }, (_, index) => shiftMonth(anchor, index + 1 - MONTH_CHIP_WINDOW))
  const range = periodRange(anchor, kind)
  return Array.from({ length: MONTHS_IN[kind] }, (_, index) => shiftMonth(range.from, index))
}

/** Looks a message up by key, with `{name}` parameters: the shape of `t`. */
export type Translate = (key: string, params?: Record<string, string | number>) => string

/**
 * The name of the previous period for «к …»: «к ноябрю», «к 4-му кварталу», «к 2025-му». The month's own word is the
 * key `budgetReview.period.toMonth.<MM>` (a language declines it its own way).
 */
export function previousLabel(anchor: string, kind: ReviewPeriod, translate: Translate): string {
  const previous = previousRange(anchor, kind)
  const year = previous.from.slice(0, 4)
  if (kind === 'year') return translate('budgetReview.period.toYear', { year })
  if (kind === 'quarter') {
    const quarter = Math.ceil(Number(previous.from.slice(5)) / 3)
    return translate('budgetReview.period.toQuarter', { quarter, year })
  }
  return translate(`budgetReview.period.toMonth.${previous.from.slice(5)}`, { year })
}
