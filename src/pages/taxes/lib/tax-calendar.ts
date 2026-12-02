import { daysUntil } from './tax-board'

/** How a deadline stands on «Сроки» (board «Tax calendar»). */
export type CalendarState = 'paid' | 'none' | 'reserved' | 'short' | 'overdue' | 'filing'

export interface CalendarLine {
  key: string
  kind: DeadlineKind | 'declaration'
  date: string
  part?: number
  amount: number
  state: CalendarState
  days: number
}

/**
 * The year's deadlines and the declaration, grouped by the year they fall in, the earliest first. A paid one is
 * «уплачен», one with nothing to pay «не нужен», a passed unpaid one «просрочен»; the open ones are covered by the set-aside money the earliest first.
 */
export function calendarYears(
  deadlines: TaxDeadline[],
  declaration: string | null,
  setAside: number,
  today: string,
): { year: string; lines: CalendarLine[] }[] {
  let rest = setAside
  const lines: CalendarLine[] = [...deadlines]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((deadline) => {
      const amount = Number(deadline.amount)
      const left = Math.max(0, amount - Number(deadline.paid))
      let state: CalendarState = 'none'
      if (deadline.kind === 'personal_filing') state = 'filing'
      else if (amount > 0 && left === 0) state = 'paid'
      else if (left > 0) {
        state = rest >= left ? 'reserved' : 'short'
        if (deadline.date < today) state = 'overdue'
        rest = Math.max(0, rest - left)
      }
      return {
        key: `${deadline.kind}-${deadline.date}-${deadline.part ?? ''}`,
        kind: deadline.kind,
        date: deadline.date,
        ...(deadline.part ? { part: deadline.part } : {}),
        amount: state === 'paid' ? amount : left,
        state,
        days: daysUntil(deadline.date, today),
      }
    })
  if (declaration)
    lines.push({
      key: 'declaration',
      kind: 'declaration',
      date: declaration,
      amount: 0,
      state: 'filing',
      days: daysUntil(declaration, today),
    })
  lines.sort((left, right) => left.date.localeCompare(right.date))
  const years = new Map<string, CalendarLine[]>()
  for (const line of lines) years.set(line.date.slice(0, 4), [...(years.get(line.date.slice(0, 4)) ?? []), line])
  return [...years].map(([year, items]) => ({ year, lines: items }))
}
