import { numberFormat } from '@/shared/lib/format'

/**
 * A day's money in a calendar cell (board 375046): signed, thousands shortened with one decimal
 * (`−1,2к`, `+30к`, `−800`); `thousands` wraps the number in the language's mark.
 */
export function shortSum(value: number, thousands: (value: string) => string): string {
  const sign = value < 0 ? '−' : '+'
  const size = Math.abs(value)
  if (size < 1000) return `${sign}${numberFormat({ maximumFractionDigits: 0 }).format(size)}`
  return `${sign}${thousands(numberFormat({ maximumFractionDigits: 1 }).format(Math.round(size / 100) / 10))}`
}
