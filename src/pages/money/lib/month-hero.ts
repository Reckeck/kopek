import type { MonthPhase } from './month-phase'

/**
 * What the hero leads with: `perDay` — the running month's «N в день» with `total` left under it; `left` / `over` —
 * what is left or overspent; `pool` — a future month's available sum; `spent` — the spent sum of a month without income.
 */
export type MonthHeroKind = 'perDay' | 'left' | 'over' | 'pool' | 'spent'

export interface MonthHero {
  kind: MonthHeroKind
  /** The big figure, never negative: an overspend is its size. */
  amount: number
  /** `perDay` only: the whole sum left until the month's end. */
  total: number | null
}

const plain = (kind: MonthHeroKind, amount: number): MonthHero => ({ kind, amount, total: null })

/** M1: the hero's figure from the core's `free` — read as it is, never recomputed. */
export function monthHero(free: FlowFree, phase: MonthPhase): MonthHero {
  if (free.pool === null) return plain('spent', Number(free.spent))
  if (phase === 'future') return plain('pool', Number(free.pool))
  const left = Number(free.left ?? 0)
  if (left < 0) return plain('over', -left)
  if (phase === 'running' && free.per_day !== null) return { kind: 'perDay', amount: Number(free.per_day), total: left }
  return plain('left', left)
}
