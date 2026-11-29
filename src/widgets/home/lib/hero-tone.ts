/**
 * The tone of «Можно потратить сегодня» (boards 460443, 399160, 399395): green on pace, amber when today's
 * figure is honestly below the day's allowance, red when the month's everyday pool runs out before its end.
 */
export type HeroTone = 'pace' | 'tight' | 'short'

export interface HeroState {
  tone: HeroTone
  /** What today may still take, never below zero (the red card reads «0 ₽»). */
  today: number
  /** How much the month is short by, when red. */
  shortfall: number
  /** The first day the pool goes below zero («деньги закончатся 24-го»). */
  runsOut: string | null
}

export function heroState(daily: DailyBudget, days: { date: string; left: number }[], today: string): HeroState {
  const left = Number(daily.left_today)
  const monthEnd = days.at(-1)?.left ?? 0
  const runsOut = days.find((day) => day.date >= today && day.left < 0)?.date ?? null
  if (monthEnd < 0) return { tone: 'short', today: Math.max(left, 0), shortfall: -monthEnd, runsOut }
  // Amber: earlier days ate into today's allowance, or today already went past it.
  const tight = Number(daily.carry) < 0 || left < 0
  return { tone: tight ? 'tight' : 'pace', today: left, shortfall: 0, runsOut: null }
}

/** Card fill, pill text and the ring around today's dot, per tone (tokens, so the dark theme follows). */
export const HERO_TONE_CLASS: Record<HeroTone, { card: string; pill: string; ring: string }> = {
  pace: { card: 'bg-success-soft', pill: 'text-success', ring: 'ring-success-soft' },
  tight: { card: 'bg-warning-soft', pill: 'text-warning', ring: 'ring-warning-soft' },
  short: { card: 'bg-destructive-soft', pill: 'text-destructive', ring: 'ring-destructive-soft' },
}
