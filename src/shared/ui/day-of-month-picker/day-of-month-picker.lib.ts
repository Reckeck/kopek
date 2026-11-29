/** The days a month can have; a short month pays on its last day (the core's rule for 29–31). */
export const DAYS_IN_MONTH = Array.from({ length: 31 }, (_unused, index) => index + 1)

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** The day an arrow, Home or End moves to from `day`, kept within 1–31; `null` for any other key. */
export function nextDay(day: number, key: string): number | null {
  if (key === 'Home') return 1
  if (key === 'End') return 31
  const step = STEPS[key]
  if (step === undefined) return null
  return Math.min(31, Math.max(1, day + step))
}
