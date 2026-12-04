import { evenPace } from './month-view'

/** «Регулярные» (board 439865): the repeats and schemes that book money on their own, switched on. */
export function regularItems(items: readonly MineItem[]): MineItem[] {
  return items.filter(
    (item) =>
      (item.kind === 'repeat' || item.kind === 'scheme') && item.active && !item.notifies && item.amount !== null,
  )
}

/** «по 20 000 ₽ в месяц — к январю 2028»: the forecast's month (1..12) and year, or null without a forecast. */
export function forecastMonth(forecast: string | null): { month: number; year: number } | null {
  const match = forecast?.match(/^(\d{4})-(\d{2})/)
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null
}

/**
 * Where a goal should be by now, 0..100 on its track: the planned sum of the target; without a plan for today, the
 * share of the time from its start to its deadline (else the forecast) gone by `now`. Undefined with neither.
 */
export function goalPace(
  progress: Pick<GoalProgress, 'planned_now' | 'forecast' | 'goal'>,
  now = Date.now(),
): number | undefined {
  const planned = Number(progress.planned_now)
  const goal = Number(progress.goal.target_amount)
  if (progress.planned_now !== null && Number.isFinite(planned) && goal > 0) {
    return Math.min(100, Math.max(0, (planned / goal) * 100))
  }
  const end = progress.goal.deadline ?? progress.forecast
  return end ? evenPace(progress.goal.starts_at, end, now) : undefined
}

/** The colour of a regular row's sum: income green with a plus, a payment with a minus, a transfer between own wallets plain. */
export function regularFlow(item: MineItem): 'income' | 'expense' | undefined {
  if (item.from_store && item.to_store) return undefined
  return Number(item.amount) > 0 ? 'income' : 'expense'
}
