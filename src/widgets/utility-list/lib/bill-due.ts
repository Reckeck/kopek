import { isPaid, lastDayOf } from '@/features/utility-month'
import { localDate } from '@/shared/lib/planning'

type DueBill = Pick<UtilityBill, 'period' | 'pay_day' | 'due_at' | 'lines'>

export function rentDueDate(period: string, dueDay: number): string {
  return `${period}-${String(Math.min(dueDay, lastDayOf(period))).padStart(2, '0')}`
}

export function lineDueDate(line: UtilityBillLine, bill: DueBill): string | null {
  if ('housing' in line.item.kind) return rentDueDate(bill.period, line.item.kind.housing.due_day)
  return bill.pay_day ? localDate(new Date(bill.due_at)) : null
}

export function isOverdue(due: string | null, today: string): boolean {
  return due !== null && today > due
}

export function billDue(bill: DueBill, today: string): { date: string | null; overdue: boolean } {
  const dates = bill.lines
    .filter((line) => !isPaid(line))
    .map((line) => lineDueDate(line, bill))
    .filter((date): date is string => date !== null)
    .sort()
  const date = dates[0] ?? null
  return { date, overdue: isOverdue(date, today) }
}
