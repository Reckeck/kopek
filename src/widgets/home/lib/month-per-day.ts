import { formatDayMonth } from '@/shared/lib/format'

export interface MonthPerDay {
  amount: number
  currency: string
  until: string
}

export function monthPerDay(flow: MonthFlow | undefined, month: string): MonthPerDay | null {
  if (!flow?.running || flow.free.per_day === null || flow.month !== month) return null
  const until = formatDayMonth(`${flow.month}-${String(flow.days_total).padStart(2, '0')}T12:00:00`)
  return { amount: Number(flow.free.per_day), currency: flow.currency, until }
}
