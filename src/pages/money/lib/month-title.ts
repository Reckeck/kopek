import { formatMonthKey } from '@/shared/lib/format'

/**
 * «Ноябрь 2026»: the month's own name, capitalised, then the year (the locale's «ноябрь 2026 г.» is not what the board
 * draws). `year: false` leaves the year out («Сентябрь»): the phone's narrow row, within the running year.
 */
export function monthTitle(key: string, year = true): string {
  const name = formatMonthKey(key, { month: 'long' })
  const title = `${name.charAt(0).toUpperCase()}${name.slice(1)}`
  return year ? `${title} ${key.slice(0, 4)}` : title
}
