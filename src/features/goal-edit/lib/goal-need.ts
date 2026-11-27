/**
 * «Нужно откладывать 16 500 ₽ в месяц» (board 529064): what is left of the target spread over the months from this one
 * to the deadline's, both counted (as the core's `need_per_month`). `null` without a deadline or a target; 0 once
 * the target is held.
 */
export function goalNeedPerMonth(
  target: number,
  held: number,
  deadline: string,
  today: Date = new Date(),
): number | null {
  const match = deadline.match(/^(\d{4})-(\d{2})/)
  if (!match || !(target > 0)) return null
  const months = (Number(match[1]) - today.getFullYear()) * 12 + (Number(match[2]) - 1 - today.getMonth()) + 1
  return Math.max(0, target - Math.max(0, held)) / Math.max(1, months)
}
