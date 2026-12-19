/** Month totals, the daily budget, goal progress and the agenda. */

import { isEssential } from '@/shared/lib/categories'
import { receiptOverride } from '@/shared/lib/receipt'
import { txLegs, txMeta } from '@/shared/lib/transactions'
import { countedKeys } from '../category-count'
import { monthShares } from '../period'
import type { MockBasis } from '../period'
import { plannedNow } from './calculator'
import { goalParts } from './savings'
import { mockEnvelopes } from '../catalog'
import { goals, isRejected, iso, now, runs } from './state'
import type { PlanningMockContext } from './state'
import { mockExpected } from './expected'
import { cashbackBackUsd, isNettedCashback } from './cashback-link'

/** Like core: the first known category decides. */
function essentialSpending(tx: Transaction, ctx: PlanningMockContext): boolean {
  for (const key of txMeta(tx).categories) {
    const category = ctx.categories.find((entry) => entry.key === key)
    if (category) return isEssential(category)
  }
  return false
}

function groupOf(tx: Transaction, ctx: PlanningMockContext): CategoryGroup | null {
  for (const key of txMeta(tx).categories) {
    const category = ctx.categories.find((entry) => entry.key === key)
    if (category) return category.group
  }
  return null
}

/** The mock budget reads USD: a receipt in USD replaces what left the account (receipt D3). */
const BUDGET_CURRENCY = 'USD'

/** Money value of a transaction in USD by its principal legs on budget stores. */
function flowValue(tx: Transaction, ctx: PlanningMockContext, incoming: boolean): number {
  const inBudget = new Set(
    ctx.stores.filter((store) => store.purpose === 'everyday' && store.kind !== 'liability').map((store) => store.id),
  )
  const receipt = incoming || !('payment' in tx) ? null : receiptOverride(tx.payment.meta.receipt, BUDGET_CURRENCY)
  const gross = txLegs(tx)
    .filter((leg) => leg.role === 'principal' && inBudget.has(leg.store_id))
    .filter((leg) => Number(leg.amount) > 0 === incoming)
    .reduce(
      (sum, leg) =>
        sum +
        (receipt === null
          ? Math.abs(Number(leg.amount)) * (Number(leg.price_usd) || ctx.priceOf(leg.asset.symbol))
          : Number(receipt)),
      0,
    )
  return incoming || !('payment' in tx)
    ? gross
    : Math.max(0, gross - cashbackBackUsd(ctx.transactions, ctx.priceOf, tx))
}

/** The tax withheld from an income, valued like its net `net` (same asset, same moment): `net × withheld / arrived`. */
function withheldValue(tx: Transaction, net: number): number {
  if (!('topup' in tx)) return 0
  const arrived = Number(tx.topup.amount)
  return arrived > 0 ? (net * Number(tx.topup.meta.tax?.withheld?.amount ?? 0)) / arrived : 0
}

/** The operations spending reads: the journal's, then the card purchases, a refund taken back off. */
const spendingOf = (ctx: PlanningMockContext) => [
  ...ctx.transactions.map((tx) => ({ tx, refund: false })),
  ...(ctx.purchases ?? []),
]

/**
 * Totals of a month. The daily budget and the per-day spending read the money date; a summary
 * may read `period` (R2): each operation counts in the months it is for, by its spread.
 */
export function monthTotals(ctx: PlanningMockContext, month: string, basis: MockBasis = 'money_date') {
  const totals = { income: 0, withheld: 0, fixed: 0, daily: 0, essentialDaily: 0, perDay: new Map<string, number>() }
  for (const { tx, refund } of spendingOf(ctx)) {
    const sign = refund ? -1 : 1
    const meta = txMeta(tx)
    const stamp = meta.timestamp
    const group = groupOf(tx, ctx)
    const counted = (value: number) =>
      monthShares(meta.period, meta.spread, stamp.slice(0, 7), value, basis)
        .filter((share) => share.month === month)
        .reduce((sum, share) => sum + share.value, 0)
    if ('topup' in tx && group === 'income' && !isNettedCashback(ctx.transactions, tx)) {
      const net = flowValue(tx, ctx, true)
      totals.income += counted(net)
      totals.withheld += counted(withheldValue(tx, net))
    }
    if ('payment' in tx && group === 'fixed') totals.fixed += counted(sign * flowValue(tx, ctx, false))
    if ('payment' in tx && group !== 'fixed' && group !== 'service' && group !== 'income') {
      const spent = counted(sign * flowValue(tx, ctx, false))
      totals.daily += spent
      if (essentialSpending(tx, ctx)) totals.essentialDaily += spent
      if (stamp.startsWith(month)) {
        const day = stamp.slice(0, 10)
        totals.perDay.set(day, (totals.perDay.get(day) ?? 0) + spent)
      }
    }
  }
  return totals
}

/** What a category limit counts: the month's payments that carry `key` or one of its subcategories. */
export function categorySpent(ctx: PlanningMockContext, month: string, key: string, basis: MockBasis = 'money_date') {
  let spent = 0
  for (const { tx, refund } of spendingOf(ctx)) {
    const sign = refund ? -1 : 1
    if (!('payment' in tx)) continue
    const meta = txMeta(tx)
    if (!countedKeys(meta.categories, ctx.categories).includes(key)) continue
    spent += monthShares(meta.period, meta.spread, meta.timestamp.slice(0, 7), sign * flowValue(tx, ctx, false), basis)
      .filter((share) => share.month === month)
      .reduce((sum, share) => sum + share.value, 0)
  }
  return spent
}

export const currentMonth = () => iso(now()).slice(0, 7)
export const money = (value: number) => String(Math.round(value * 100) / 100)

export function monthSummary(
  ctx: PlanningMockContext,
  month: string,
  savingsRate: number,
  basis: MockBasis = 'period',
): MonthSummary {
  const totals = monthTotals(ctx, month, basis)
  const fact = totals.income - totals.fixed - totals.daily
  const plan = totals.income * savingsRate
  return {
    month,
    currency: ctx.budgetCurrency,
    income: money(totals.income),
    withheld: money(totals.withheld),
    fixed: money(totals.fixed),
    daily: money(totals.daily),
    essential_daily: money(totals.essentialDaily),
    savings_plan: money(plan),
    savings_fact: money(fact),
    deviation: money(fact - plan),
    saved_pct: totals.income ? money((fact / totals.income) * 100) : '0',
    savings_moved: '0',
    budget_in: '0',
    budget_out: '0',
    not_executed: runs.filter((run) => isRejected(run.outcome) && run.planned_at.startsWith(month)).length,
    complete: true,
  }
}

/** The open items marked `reserve` in the budget currency (v34-q3, ADR 06); another currency counts nothing here. */
function reservedInTransit(currency: string): number {
  return mockExpected
    .filter((item) => item.reserve && (item.state === 'planned' || item.state === 'in_transit'))
    .filter((item) => item.asset.symbol.toUpperCase() === currency.toUpperCase())
    .reduce((sum, item) => sum + Number(item.amount), 0)
}

export interface MockAllowance {
  income: number
  fixed: number
  savings: number
}

export function dailyBudget(
  ctx: PlanningMockContext,
  mode: DailyBudgetMode,
  savingsRate: number,
  allowance: MockAllowance | null = null,
): DailyBudget {
  const today = iso(now()).slice(0, 10)
  const totals = monthTotals(ctx, currentMonth())
  const days = new Date(now().getFullYear(), now().getMonth() + 1, 0).getDate()
  const plan = allowance ?? {
    income: totals.income,
    fixed: totals.fixed,
    savings: totals.income * savingsRate,
  }
  const perDay = (plan.income - plan.fixed - plan.savings) / days
  let carry = 0
  for (let day = 1; day < now().getDate(); day++) {
    const key = `${currentMonth()}-${String(day).padStart(2, '0')}`
    carry += perDay - (totals.perDay.get(key) ?? 0)
  }
  const spent = totals.perDay.get(today) ?? 0
  const reserved = reservedInTransit(ctx.budgetCurrency)
  const available = perDay + carry - reserved
  return {
    mode,
    currency: ctx.budgetCurrency,
    date: today,
    per_day: money(perDay),
    carry: money(carry),
    available: money(available),
    spent_today: money(spent),
    left_today: money(available - spent),
    income: money(plan.income),
    fixed: money(plan.fixed),
    savings_plan: money(plan.savings),
    free: '0',
    days,
    next_income: null,
    manual_limit: null,
    reserved: money(reserved),
    waiting_bills: '0',
    skipped_no_rate: 0,
  }
}

export function goalProgress(ctx: PlanningMockContext): GoalProgress[] {
  return goals
    .filter((goal) => goal.active)
    .map((goal) => {
      const ids = new Set(goal.scope.store_ids)
      // Like the core: envelopes linked to the goal are its savings, else its wallets.
      const linked = mockEnvelopes.filter((entry) => entry.goal_id === goal.id)
      const unit = ctx.priceOf(goal.currency.toUpperCase()) || 1
      const several = (goal.parts ?? []).length > 0
      const saved = linked.length
        ? linked.reduce((sum, entry) => sum + (Number(entry.allocated) * ctx.priceOf(entry.asset.symbol)) / unit, 0)
        : several
          ? 0
          : ctx.transactions
              .flatMap((tx) => txLegs(tx))
              .filter((leg) => leg.role === 'principal' && ids.has(leg.store_id))
              .reduce((sum, leg) => sum + Number(leg.amount) * ctx.priceOf(leg.asset.symbol), 0)
      const start = new Date(goal.starts_at).getTime()
      const deposits = ctx.transactions.filter(
        (tx) =>
          new Date(txMeta(tx).timestamp).getTime() >= start &&
          txLegs(tx).some((leg) => leg.role === 'principal' && ids.has(leg.store_id) && Number(leg.amount) > 0),
      ).length
      // The targets together at today's rates: one target is itself.
      const target = several
        ? goal.parts.reduce(
            (sum, item) => sum + (Number(item.target_amount) * (ctx.priceOf(item.currency.toUpperCase()) || 1)) / unit,
            0,
          )
        : Number(goal.target_amount)
      const deadline = goal.deadline ? new Date(goal.deadline) : null
      const monthsLeft = deadline
        ? Math.max(1, (deadline.getFullYear() - now().getFullYear()) * 12 + deadline.getMonth() - now().getMonth() + 1)
        : null
      const need = monthsLeft ? Math.max(0, target - saved) / monthsLeft : null
      const issues: RealismIssue[] = []
      if (need !== null && goal.monthly_commitment && need > Number(goal.monthly_commitment)) {
        issues.push({ over_commitment: { need: money(need), commitment: goal.monthly_commitment } })
      }
      return {
        goal,
        saved: money(saved),
        contributed: money(saved),
        fx_gain: '0',
        pct: money(target ? (saved / target) * 100 : 0),
        months_total: monthsLeft,
        months_left: monthsLeft,
        need_per_month: need === null ? null : money(need),
        realistic: issues.length === 0,
        issues,
        // The mock has no trend: on time when the plan holds.
        forecast: goal.deadline && issues.length === 0 ? goal.deadline.slice(0, 10) : null,
        accumulating: deposits > 0,
        planned_now: plannedNow(goal),
        deposits,
        parts: goalParts(goal, saved),
      }
    })
}
