import { formatMonthKey } from '@/shared/lib/format'

/** «Ноябрь 2026»: the month's own name, capitalised, then the year (the locale's «ноябрь 2026 г.» is not what the board draws). */
export function monthTitle(key: string): string {
  const name = formatMonthKey(key, { month: 'long' })
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${key.slice(0, 4)}`
}
