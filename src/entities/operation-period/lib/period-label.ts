import { periodMonths } from './period-form'

/** A translate function (`t` of `useI18n` or `i18n.global.t`). */
export type PeriodTranslate = (key: string, params?: Record<string, unknown>) => string

const monthIndex = (day: string) => Number(day.slice(5, 7)) - 1
const dayNumber = (day: string) => Number(day.slice(8, 10))
const yearOf = (day: string) => day.slice(0, 4)

/** Short month names of the locale (`period.months.short`, comma separated). */
function monthName(day: string, t: PeriodTranslate): string {
  return t('period.months.short').split(',')[monthIndex(day)] ?? day.slice(5, 7)
}

/**
 * «за окт», «за 16–31 окт», «за 4 кв.», «за 2026 год», «за 3 окт – 15 янв»: the period as a chip says it. The year is
 * added when the period lies in another year than `moneyDate` (`YYYY-MM-DD…`); without a date it is left out.
 */
export function periodLabel(period: OpPeriod, t: PeriodTranslate, moneyDate = ''): string {
  const otherYear =
    Boolean(moneyDate) && (yearOf(period.start) !== yearOf(moneyDate) || yearOf(period.end) !== yearOf(moneyDate))
  const year = yearOf(period.start)
  const month = monthName(period.start, t)
  switch (period.kind) {
    case 'month':
      return t(otherYear ? 'period.label.monthYear' : 'period.label.month', { month, year })
    case 'half':
      return t(otherYear ? 'period.label.halfYear' : 'period.label.half', {
        from: dayNumber(period.start),
        to: dayNumber(period.end),
        month,
        year,
      })
    case 'quarter':
      return t(otherYear ? 'period.label.quarterYear' : 'period.label.quarter', {
        quarter: Math.floor(monthIndex(period.start) / 3) + 1,
        year,
      })
    case 'year':
      return t('period.label.year', { year })
    default: {
      const withYear = otherYear || yearOf(period.start) !== yearOf(period.end)
      const side = (day: string) =>
        t(withYear ? 'period.label.dayYear' : 'period.label.day', {
          day: dayNumber(day),
          month: monthName(day, t),
          year: yearOf(day),
        })
      return t('period.label.range', { from: side(period.start), to: side(period.end) })
    }
  }
}

/**
 * The small chip of an operation row: the period's label only when it differs from the month of the money date
 * (an operation without a period, or for its own month, says nothing).
 */
export function periodBadge(period: OpPeriod | null | undefined, moneyDate: string, t: PeriodTranslate): string | null {
  if (!period) return null
  const ownMonth = moneyDate.slice(0, 7)
  const months = periodMonths(period)
  if (period.kind === 'month' && months.length === 1 && months[0] === ownMonth) return null
  return periodLabel(period, t, moneyDate)
}

/** «Бюджет посчитает всю сумму в ноябре» (B7): a period over several months counts whole in the month of the money date. */
export function wholeMonthHint(moneyDate: string, t: PeriodTranslate): string {
  return t('period.hint.wholeMonth', { month: t(`period.in.${moneyDate.slice(5, 7)}`) })
}
