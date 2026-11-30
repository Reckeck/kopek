import { halfOf, halfPeriod, monthPeriod, periodOfKind, quarterPeriod, yearPeriod } from '@/entities/operation-period'

/** The period of the same kind `delta` units away: a month, a half-month, a quarter or a year (a range stays). */
export function stepPeriod(period: OpPeriod, delta: number): OpPeriod {
  const start = period.start
  switch (period.kind) {
    case 'month':
      return monthPeriod(start, delta)
    case 'half': {
      const index = (halfOf(start) === 'second' ? 1 : 0) + delta
      const months = Math.floor(index / 2)
      return halfPeriod(monthPeriod(start, months).start, index - months * 2 === 1 ? 'second' : 'first')
    }
    case 'quarter':
      return quarterPeriod(monthPeriod(start, delta * 3).start)
    case 'year':
      return yearPeriod(monthPeriod(start, delta * 12).start)
    default:
      return period
  }
}

/** The picker's switch to another kind keeps the place: the new period starts around the old one's first day. */
export function switchKind(period: OpPeriod, kind: PeriodKind): OpPeriod {
  if (kind === 'range') return { kind: 'range', start: period.start, end: period.end }
  return periodOfKind(kind, period.start)
}
