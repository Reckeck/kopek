import { BUDGET_WARN_PERCENT } from '@/features/budget-edit'
import type { ProgressTone } from '@/shared/ui/progress-bar'

export interface BudgetBar {
  /** Fill of the track, 0..100. */
  value: number
  tone: ProgressTone
  /** Where the limit sits on the track once spending passed it; none while under. */
  marker?: number
}

/**
 * The bar of a Budget row. Under the limit the fill is the used share; past it the fill is full and
 * a tick shows where the limit was. Amber from the warning share when the limit warns, red past the limit.
 */
export function budgetBar(usedRatio: number, warn: boolean): BudgetBar {
  const percent = Math.max(0, Math.round((Number.isFinite(usedRatio) ? usedRatio : 0) * 100))
  if (percent > 100) return { value: 100, tone: 'destructive', marker: (100 / percent) * 100 }
  if (percent === 100) return { value: 100, tone: 'destructive' }
  return { value: percent, tone: warn && percent >= BUDGET_WARN_PERCENT ? 'warning' : 'primary' }
}

/** Days left in the period, at least one: the divisor of «left per day». */
export function daysLeft(periodEnd: string, now = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(periodEnd) - now) / 86_400_000))
}

export interface LimitBarGeometry {
  /** Fill of the in-limit part, 0..100 of the track. */
  value: number
  tone: ProgressTone
  /** Past the limit: where the limit mark sits (the track is scaled to the spent amount); the red part runs from there to the end. */
  limitAt?: number
}

/**
 * The bar of a limit drawn against what is spent. Under the limit it is the used share (amber from the warning share when the
 * limit warns). Past it the track is scaled to the spent amount: the in-limit part keeps the normal colour up to the limit
 * mark and the overrun is the red segment after it.
 */
export function limitBarGeometry(spent: number, limit: number, warn: boolean): LimitBarGeometry {
  if (!Number.isFinite(spent) || !Number.isFinite(limit) || spent <= 0) return { value: 0, tone: 'primary' }
  if (limit <= 0) return { value: 0, tone: 'primary' }
  if (spent > limit) return { value: (limit / spent) * 100, tone: 'primary', limitAt: (limit / spent) * 100 }
  return budgetBar(spent / limit, warn)
}
