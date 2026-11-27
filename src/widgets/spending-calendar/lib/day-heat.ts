/** The heat of a day (board 409200): 0 for nothing spent, then 1–4 by its share of the month's biggest day. */
export function heatLevel(spent: number, max: number): number {
  if (spent <= 0 || max <= 0) return 0
  return Math.min(4, Math.max(1, Math.ceil((spent / max) * 4)))
}

/** `YYYY-MM-DD` → 0 for Monday … 6 for Sunday. */
export function weekdayIndex(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return (new Date(year, month - 1, day).getDay() + 6) % 7
}

/**
 * «в 3 раза больше обычной субботы»: the day's spending against the mean of the month's other past days of
 * the same weekday; `null` when there is nothing to compare with.
 */
export function weekdayRatio(days: { date: string; spent: number }[], date: string, today: string): number | null {
  const own = days.find((day) => day.date === date)
  const others = days.filter(
    (day) => day.date !== date && day.date <= today && weekdayIndex(day.date) === weekdayIndex(date),
  )
  if (!own || !others.length) return null
  const mean = others.reduce((sum, day) => sum + day.spent, 0) / others.length
  return mean > 0 ? own.spent / mean : null
}
