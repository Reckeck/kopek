const periodOf = (month: Date) => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`

/** The month of `today`: the last month a bill can be entered for. */
export function currentPeriodOf(today: Date): string {
  return periodOf(today)
}

/** The month before `today`: bills are paid a month late, so it is the one still being paid. */
export function previousPeriodOf(today: Date): string {
  return periodOf(new Date(today.getFullYear(), today.getMonth() - 1, 1))
}

/**
 * The month a bill opens on by default: the one before today while it still has a line to pay, else the current
 * month. `previous` is that month's bill, `undefined` while it loads (the previous month is kept meanwhile).
 */
export function defaultBillPeriod(today: Date, previous: { lines: { paid: string }[] } | undefined): string {
  const waiting = !previous || previous.lines.some((line) => !(Number(line.paid) > 0))
  return waiting ? previousPeriodOf(today) : currentPeriodOf(today)
}

/** `YYYY-MM` moved by `offset` months. */
export function shiftPeriod(period: string, offset: number): string {
  const [year, month] = period.split('-').map(Number)
  const moved = new Date(year, month - 1 + offset, 1)
  return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}`
}

/**
 * The month a changed price holds from by default (Q93): the next bill not booked yet — the month after the last one
 * with a payment, else the bill on screen now.
 */
export function defaultRatesFrom(months: Pick<UtilityMonth, 'period' | 'payments'>[], today: Date): string {
  const lastPaid = months.filter((month) => month.payments.length > 0).at(-1)?.period
  return lastPaid ? shiftPeriod(lastPaid, 1) : previousPeriodOf(today)
}
