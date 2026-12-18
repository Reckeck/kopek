/** Where the shown month stands against the running one: over, running or still ahead. */
export type MonthPhase = 'closed' | 'running' | 'future'

/** The phase of `month` (`YYYY-MM`) against the running month `now`. */
export function monthPhase(month: string, now: string): MonthPhase {
  if (month < now) return 'closed'
  return month === now ? 'running' : 'future'
}
