import { shiftPeriod } from '@/shared/lib/utility-period'

import { type MeterField, usedOf } from './meter-fields'

/** How much of a month is paid: every counted item, some of them, or none. */
export type MonthStatus = 'paid' | 'partly' | 'none'

/** The rent an automation already pays: left out, so it is not paid twice. */
export const automated = (line: UtilityBillLine) =>
  'housing' in line.item.kind && Boolean(line.item.kind.housing.automation_id)

export const isPaid = (line: UtilityBillLine) => Number(line.paid) > 0

/** The last `count` months up to and including `last` (`YYYY-MM`), oldest first. */
export function lastMonths(last: string, count = 6): string[] {
  return Array.from({ length: count }, (_, index) => shiftPeriod(last, index - count + 1))
}

/** A month's state from its bill; items an automation pays do not count. `null` while the bill is not loaded. */
export function monthStatus(bill: UtilityBill | undefined): MonthStatus | null {
  if (!bill) return null
  const counted = bill.lines.filter((line) => !automated(line))
  const paid = counted.filter(isPaid).length
  if (!counted.length || !paid) return 'none'
  return paid === counted.length ? 'paid' : 'partly'
}

/** The typed readings of a meter's fields as the formula wants them; `null` until every zone is at or above its previous. */
export function readingsOf(fields: MeterField[], typed: Record<string, string>): FormulaZoneReading[] | null {
  if (!fields.length) return null
  if (!fields.every((field) => usedOf(field.previous, typed[field.key] ?? '') !== null)) return null
  return fields.map((field) => ({
    zone: field.zone,
    previous: field.previous ?? '0',
    current: typed[field.key] ?? '',
  }))
}

/** What the typed readings of a meter used, per zone and in all; `null` until they are ready. */
export function usedByZone(fields: MeterField[], typed: Record<string, string>): number[] | null {
  const used = fields.map((field) => usedOf(field.previous, typed[field.key] ?? ''))
  return used.every((value): value is number => value !== null) ? used : null
}

/** A sum as the amount field holds it: no float tails. */
export const amountText = (value: number | string) => String(Math.round(Number(value) * 100) / 100)

/** The sum of the amounts of the ticked rows. */
export const totalOf = (amounts: string[]) => amounts.reduce((sum, amount) => sum + (Number(amount) || 0), 0)
