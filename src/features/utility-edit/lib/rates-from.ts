import { billPeriodOf, shiftPeriod } from '@/shared/lib/utility-period'

/**
 * The month a changed price holds from by default (Q93): the next bill not booked yet — the month after the last one
 * with a payment, else the bill on screen now.
 */
export function defaultRatesFrom(months: Pick<UtilityMonth, 'period' | 'payments'>[], today: Date): string {
  const lastPaid = months.filter((month) => month.payments.length > 0).at(-1)?.period
  return lastPaid ? shiftPeriod(lastPaid, 1) : billPeriodOf(today)
}
