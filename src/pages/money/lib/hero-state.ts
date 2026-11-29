/**
 * The state of the month summary (Q50): what the card says and how it is dressed. A closed month shows its result; a
 * running one is over the month's money (nothing left, honest «перерасход»), above the even pace but not yet over, or
 * in pace. Only the in-pace state is the «all good» card.
 */
export type HeroState = 'past-ok' | 'past-over' | 'over' | 'off-pace' | 'on-pace'

export interface HeroInput {
  past: boolean
  /** A closed month: its limits went over. */
  resultOver: boolean
  /** What the running month has left (a negative number is an overrun); null while unknown. */
  left: number | null
  onPace: boolean
}

export function heroState({ past, resultOver, left, onPace }: HeroInput): HeroState {
  if (past) return resultOver ? 'past-over' : 'past-ok'
  if (left !== null && left < 0) return 'over'
  return onPace ? 'on-pace' : 'off-pace'
}

/** The card's background: the success tint only for «all good»; an overrun and a closed month's overrun are not it. */
export function heroCardClass(state: HeroState): string {
  if (state === 'past-over') return 'bg-destructive-soft'
  if (state === 'over' || state === 'off-pace') return 'bg-warning-soft'
  return 'bg-success-soft'
}

/** The amount of an overrun without its sign: «Перерасход 391 $», not «−391 $». */
export function overrunAmount(left: string | number): string {
  return String(left).replace(/^[-−]/, '')
}

/**
 * The bar of an overrun: the month's money (what is spent plus what is left, here less than the spent) is the plan mark, the
 * spending past it the red segment; `LimitBar` draws both from these two numbers.
 */
export function overBar(spent: number, left: number): { spent: number; limit: number } {
  return { spent, limit: Math.max(0, spent + left) }
}
