/**
 * How far the level is from today's price, in percent of the price (`+6,9 %` on board 383287): positive when the
 * level is above. `null` while there is no price or no level to compare.
 */
export function targetDelta(current: number | null, level: string): number | null {
  const target = Number(level)
  if (current === null || !(current > 0) || !(target > 0)) return null
  return ((target - current) / current) * 100
}
