/**
 * «Можно потратить сегодня» reads the month's headline of the Budget page (`MonthFlow.free`, never recomputed):
 * green while the pool lasts and the month is on pace, amber when it lasts but spending runs ahead of an even
 * pace, red when the pool is overspent (boards 460443, 399160, 399395).
 */
export type HeroTone = 'pace' | 'tight' | 'short'

export interface HeroState {
  tone: HeroTone
  /** Today's share, the Budget page's «N в день»; the whole rest on the month's last day; zero when red. */
  today: number
  /** What is left of the pool until the month's end; negative when overspent. */
  left: number
  /** The size of the overspend, when red. */
  shortfall: number
  currency: string
  /** The month's last day, `YYYY-MM-DD`. */
  until: string
}

const dayOf = (month: string, day: number) => `${month}-${String(day).padStart(2, '0')}`

/** `null` while the flow is not the running `month`'s, or the month has no income to plan from. */
export function heroState(flow: MonthFlow | undefined, month: string): HeroState | null {
  if (!flow?.running || flow.month !== month || flow.free.pool === null || flow.free.left === null) return null
  const left = Number(flow.free.left)
  const base = { left, currency: flow.currency, until: dayOf(flow.month, flow.days_total) }
  if (left < 0) return { ...base, tone: 'short', today: 0, shortfall: -left }
  const today = flow.free.per_day === null ? left : Number(flow.free.per_day)
  const tight = Number(flow.free.pace_delta ?? 0) < 0
  return { ...base, tone: tight ? 'tight' : 'pace', today, shortfall: 0 }
}

export interface HeroBurn {
  days: { date: string; left: number }[]
  /** The last lived day: where the solid line ends. */
  today: string
}

/**
 * The burn-down of the same pool: `pool − spent so far` on the lived days, then today's share a day until the
 * month's end (it lands on zero); an overspent pool stays where it is.
 */
export function heroBurn(flow: MonthFlow | undefined, month: string): HeroBurn | null {
  const state = heroState(flow, month)
  if (!flow || !state) return null
  const pool = Number(flow.free.pool)
  const lived = flow.cumulative.filter((entry) => entry.spent !== null)
  const last = lived.at(-1)
  if (!last) return null
  const ahead = Array.from({ length: Math.max(flow.days_total - last.day, 0) }, (_, index) => last.day + index + 1)
  const share = ahead.length > 0 ? Math.max(state.left, 0) / ahead.length : 0
  return {
    days: [
      ...lived.map((entry) => ({ date: dayOf(flow.month, entry.day), left: pool - Number(entry.spent) })),
      ...ahead.map((day) => ({ date: dayOf(flow.month, day), left: state.left - share * (day - last.day) })),
    ],
    today: dayOf(flow.month, last.day),
  }
}

/** The running month has no income to plan from: the card stays grey and asks for one instead of a figure. */
export function heroNoIncome(flow: MonthFlow | undefined, month: string): boolean {
  return Boolean(flow?.running && flow.month === month && flow.free.pool === null)
}

/** Where «Задать доход» leads: the salary automation the month's income is planned from. */
export const SET_INCOME_TO = { name: 'automations', query: { new: 'salary' } } as const

/** Card fill, pill text and the ring around today's dot, per tone (tokens, so the dark theme follows). */
export const HERO_TONE_CLASS: Record<HeroTone, { card: string; pill: string; ring: string }> = {
  pace: { card: 'bg-success-soft', pill: 'text-success', ring: 'ring-success-soft' },
  tight: { card: 'bg-warning-soft', pill: 'text-warning', ring: 'ring-warning-soft' },
  short: { card: 'bg-destructive-soft', pill: 'text-destructive', ring: 'ring-destructive-soft' },
}
