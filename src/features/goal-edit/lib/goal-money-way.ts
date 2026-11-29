/** «Отложить» puts money aside for a goal, «Вернуть» gives it back (boards 994333, 528269). */
export type GoalMoneyWay = 'put' | 'take'

/**
 * What the goal will hold after the typed sum: more when putting aside, less when giving back (the core gives back at
 * most what the goal holds, so never under zero). `null` until a sum is typed or while the saved amount is unknown.
 */
export function goalAfter(way: GoalMoneyWay, saved: string | null, typed: number): number | null {
  if (!(typed > 0) || saved === null) return null
  const held = Number(saved)
  return way === 'put' ? held + typed : Math.max(0, held - typed)
}
