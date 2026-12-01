/** A deadline as «Ближайшие сроки» shows it: what is left, and whether the reserve covers it. */
export interface DeadlineLine {
  deadline: TaxDeadline
  left: number
  /** The reserve covers it, the earliest deadline first. */
  reserved: boolean
  days: number
}

const DAY = 86_400_000

/** Whole days from `today` to `date` (both `YYYY-MM-DD`). */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY)
}

/**
 * The open deadlines from `today`, the earliest first, each marked covered while the set-aside money lasts (the board's
 * «отложено» / «не отложено»).
 */
export function deadlineLines(deadlines: TaxDeadline[], setAside: number, today: string): DeadlineLine[] {
  let rest = setAside
  return [...deadlines]
    .map((deadline) => ({ deadline, left: Math.max(0, Number(deadline.amount) - Number(deadline.paid)) }))
    .filter((line) => line.left > 0 && line.deadline.date >= today)
    .sort((left, right) => left.deadline.date.localeCompare(right.deadline.date))
    .map((line) => {
      const reserved = rest >= line.left
      rest = Math.max(0, rest - line.left)
      return { ...line, reserved, days: daysUntil(line.deadline.date, today) }
    })
}

/** The three parts of the summary bar: paid, set aside, short; each a share of the total. */
export function barParts(reserve: TaxReserveView, total: number): { paid: number; aside: number; short: number } {
  const whole = Math.max(total, Number(reserve.paid) + Number(reserve.set_aside) + Number(reserve.short), 1)
  return {
    paid: (Number(reserve.paid) / whole) * 100,
    aside: (Math.min(Number(reserve.set_aside), Number(reserve.need)) / whole) * 100,
    short: (Number(reserve.short) / whole) * 100,
  }
}

/** The last open deadline the reserve has to reach («Нужно до 1 июля 2027»). */
export function lastDeadline(deadlines: TaxDeadline[]): string | null {
  const open = deadlines.filter((deadline) => Number(deadline.amount) > Number(deadline.paid))
  return open.length
    ? (open
        .map((deadline) => deadline.date)
        .sort()
        .at(-1) ?? null)
    : null
}
