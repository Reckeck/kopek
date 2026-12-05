import { monthElapsed } from './month-view'
import { goalPace } from './plan-view'

/** The even-pace tick of a month's bars, 0..100: whole for a closed month, none for one to come, the days gone for the running one. */
export function monthGone(month: string, today: string): number {
  const running = today.slice(0, 7)
  if (month < running) return 100
  if (month > running) return 0
  return monthElapsed(today)
}

/** A limit offered for a category without one: its usual monthly spending to the nearest hundred, at least a hundred; 0 with no history. */
export function usualLimit(average: number): number {
  if (!(average > 0)) return 0
  return Math.max(100, Math.round(average / 100) * 100)
}

/** The month's money by the formula of «План месяца»: income − fixed − put aside = flexible. */
export interface PlanFormula {
  income: number
  fixed: number
  savings: number
  flexible: number
}

/** The formula from the calendar's pool; `null` while the month has no pool (no income known). */
export function planFormula(pool: CalendarPool | null | undefined): PlanFormula | null {
  if (!pool) return null
  const income = Number(pool.income)
  const fixed = Number(pool.planned_fixed)
  const savings = Number(pool.savings)
  return { income, fixed, savings, flexible: income - fixed - savings }
}

export interface FormulaShare {
  key: 'fixed' | 'savings' | 'flexible'
  amount: number
  percent: number
}

/** The strip's three parts as shares of the income (0..100); a part below zero draws nothing. */
export function formulaShares(formula: PlanFormula): FormulaShare[] {
  const total = Math.max(formula.income, formula.fixed + formula.savings + Math.max(0, formula.flexible), 1)
  return (['fixed', 'savings', 'flexible'] as const).map((key) => ({
    key,
    amount: formula[key],
    percent: (Math.max(0, formula[key]) / total) * 100,
  }))
}

export type GoalStatus = { kind: 'paused' } | { kind: 'ok' } | { kind: 'behind'; lag: number }

/** How far behind the plan a goal may be, as a share of its target, before it is called behind. */
const BEHIND_TOLERANCE = 0.01

/**
 * A goal's chip: paused when off; behind by the sum short of where it should stand by now (`goalPace`: the plan's sum
 * or the share of the time gone); otherwise on schedule. A reached target is on schedule.
 */
export function goalStatus(progress: GoalProgress, now = Date.now()): GoalStatus {
  if (!progress.goal.active) return { kind: 'paused' }
  const target = Number(progress.goal.target_amount)
  const saved = Number(progress.saved)
  const pace = goalPace(progress, now)
  if (pace === undefined || !(target > 0) || saved >= target) return { kind: 'ok' }
  const lag = (pace / 100) * target - saved
  return lag > target * BEHIND_TOLERANCE ? { kind: 'behind', lag } : { kind: 'ok' }
}

/** The first behind goal of the list: the one whose projection the sheet draws. */
export function firstBehind(goals: readonly GoalProgress[], now = Date.now()): GoalProgress | null {
  return goals.find((entry) => goalStatus(entry, now).kind === 'behind') ?? null
}
