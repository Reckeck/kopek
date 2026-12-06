/**
 * The month plan as a draft (`preview_month_plan`, `apply_month_plan`), shaped like `plan_preview.rs`: the split
 * of the income under the stored share and under the draft's, the balance of the everyday accounts by day — real
 * up to today, then the scheduled operations of «Мои», the put-aside share of every income and the day's
 * allowance — and what the put-aside gives every goal. Rough, as the rest of the mock: no rent or loan rows.
 */

import { txLegs, txMeta } from '@/shared/lib/transactions'
import { currentMonth, goalProgress, money, monthTotals } from './budget-calc'
import { myAutomations } from './mine'
import { fail, iso, now } from './state'
import type { PlanningMockContext } from './state'

const pad = (value: number) => String(value).padStart(2, '0')
const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

interface Step {
  date: string
  name: string
  kind: MarkerKind
  amount: number
}

/** Like the core: the month's income and mandatory spending are what is booked plus what is still scheduled. */
function partsOf(
  ctx: PlanningMockContext,
  rate: number,
  days: number,
  planned: Step[],
): PlanParts & { perDay: number } {
  const totals = monthTotals(ctx, currentMonth())
  const ahead = (kind: MarkerKind) =>
    planned.filter((step) => step.kind === kind).reduce((sum, step) => sum + Math.abs(step.amount), 0)
  const income = totals.income + ahead('income')
  const fixed = totals.fixed + ahead('fixed')
  const aside = income * rate
  const flexible = income - fixed - aside
  return {
    income: money(income),
    fixed: money(fixed),
    put_aside: money(aside),
    flexible: money(flexible),
    per_day: money(flexible / days),
    perDay: Math.max(0, flexible / days),
  }
}

/** Scheduled operations of this month after today, as they move the shown accounts. */
function stepsOf(
  ctx: PlanningMockContext,
  shown: Set<string>,
  today: string,
  rateOf: (symbol: string) => number,
): Step[] {
  const month = today.slice(0, 7)
  const steps: Step[] = []
  for (const row of myAutomations()) {
    if (!row.active || row.notifies || row.amount === null || !row.next_at) continue
    const date = dayKey(new Date(row.next_at))
    if (!date.startsWith(month) || date <= today) continue
    const value = Math.abs(Number(row.amount)) * rateOf(row.asset?.symbol ?? row.currency ?? ctx.budgetCurrency)
    const own = row.from_store !== null && row.to_store !== null
    let amount = 0
    if (own) amount = (shown.has(row.to_store ?? '') ? value : 0) - (shown.has(row.from_store ?? '') ? value : 0)
    else if ((row.stores ?? [row.from_store ?? row.to_store ?? '']).some((id) => shown.has(id)))
      amount = Number(row.amount) > 0 ? value : -value
    if (amount === 0) continue
    const kind: MarkerKind = own ? 'other' : amount > 0 ? 'income' : 'fixed'
    steps.push({ date, name: row.name, kind, amount })
  }
  return steps.sort((left, right) => left.date.localeCompare(right.date))
}

function project(start: number, dates: string[], steps: Step[], rate: number, perDay: number): number[] {
  let balance = start
  return dates.map((date) => {
    for (const step of steps.filter((entry) => entry.date === date)) {
      balance += step.amount
      if (step.kind === 'income') balance -= step.amount * rate
    }
    balance -= perDay
    return balance
  })
}

function lowestOf(today: string, start: number, dates: string[], ahead: number[], steps: Step[]): ProjectionLow {
  let date = today
  let balance = start
  ahead.forEach((value, index) => {
    if (value < balance) {
      balance = value
      date = dates[index]
    }
  })
  const income = steps.find((step) => step.kind === 'income' && step.date > date)
  return { date, balance: money(balance), next_income: income?.date ?? null, next_income_name: income?.name ?? null }
}

function reachMonth(left: number, adds: number): string | null {
  if (adds <= 0) return null
  const months = Math.min(1200, Math.max(1, Math.ceil(left / adds)))
  const at = new Date(now().getFullYear(), now().getMonth() + months - 1, 1)
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}`
}

function goalEffects(
  ctx: PlanningMockContext,
  before: number,
  after: number,
  rateOf: (symbol: string) => number,
): GoalEffect[] {
  const open = goalProgress(ctx)
    .map((item) => {
      const left = Number(item.goal.target_amount) - Number(item.saved)
      const asks = Number(item.goal.monthly_commitment ?? item.need_per_month ?? 0) || left / 12
      return { item, left, weight: asks * rateOf(item.goal.currency) }
    })
    .filter((entry) => entry.left > 0 && entry.weight > 0)
  const total = open.reduce((sum, entry) => sum + entry.weight, 0)
  return open.map(({ item, left, weight }) => {
    const adds = (pool: number) => Math.min(left, (Math.max(0, pool) * weight) / total / rateOf(item.goal.currency))
    return {
      goal_id: item.goal.id,
      name: item.goal.name,
      currency: item.goal.currency,
      adds_before: money(adds(before)),
      adds_after: money(adds(after)),
      reach_before: reachMonth(left, adds(before)),
      reach_after: reachMonth(left, adds(after)),
    }
  })
}

function checked(draft: PlanDraft): number {
  const rate = Number(draft.savings_rate)
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) fail('the savings rate must be between 0 and 100%')
  if (Number(draft.manual_income ?? 0) < 0 || Number(draft.manual_expenses ?? 0) < 0)
    fail('the monthly income and spending cannot be negative')
  if (draft.carry_since && !/^\d{4}-\d{2}$/.test(draft.carry_since))
    fail(`month ${draft.carry_since}: expected YYYY-MM`)
  return rate
}

const sameDraft = (draft: PlanDraft, settings: Settings) =>
  Number(draft.savings_rate) === Number(settings.savings_rate) &&
  draft.daily_budget_mode === settings.daily_budget_mode &&
  Number(draft.manual_income ?? 0) === Number(settings.manual_income ?? 0) &&
  Number(draft.manual_expenses ?? 0) === Number(settings.manual_expenses ?? 0) &&
  (draft.carry_since ?? null) === (settings.carry_since ?? null)

export function mockPlanPreview(
  ctx: PlanningMockContext,
  settings: Settings,
  draft: PlanDraft,
  storeIds: string[],
): PlanPreview {
  const rateAfter = checked(draft)
  const rateBefore = Number(settings.savings_rate)
  const unit = ctx.priceOf(ctx.budgetCurrency.toUpperCase()) || 1
  const rateOf = (symbol: string) => (ctx.priceOf(symbol.toUpperCase()) || 1) / unit
  const today = dayKey(now())
  const month = today.slice(0, 7)
  const length = new Date(now().getFullYear(), now().getMonth() + 1, 0).getDate()
  const everyday = ctx.stores.filter(
    (store) => store.purpose === 'everyday' && store.kind !== 'liability' && !store.archived,
  )
  const shown = new Set(storeIds.length ? storeIds : everyday.map((store) => store.id))
  for (const id of storeIds) if (!ctx.stores.some((store) => store.id === id)) fail(`store ${id}`, 'MISSING')

  // The balance of now and what every lived day of the month moved.
  let balance = 0
  const moved = new Map<string, number>()
  for (const tx of ctx.transactions) {
    const stamp = txMeta(tx).timestamp
    if (stamp > iso(now())) continue
    const date = dayKey(new Date(stamp))
    for (const leg of txLegs(tx)) {
      if (!shown.has(leg.store_id)) continue
      const value = Number(leg.amount) * rateOf(leg.asset.symbol)
      balance += value
      if (date.startsWith(month)) moved.set(date, (moved.get(date) ?? 0) + value)
    }
  }
  const projection: ProjectionDay[] = []
  let held = balance
  for (let day = now().getDate(); day >= 1; day--) {
    const date = `${month}-${pad(day)}`
    projection.unshift({ date, before: money(held), after: money(held), projected: false })
    held -= moved.get(date) ?? 0
  }

  const planned = stepsOf(ctx, new Set(everyday.map((store) => store.id)), today, rateOf)
  const before = partsOf(ctx, rateBefore, length, planned)
  const after = partsOf(ctx, rateAfter, length, planned)
  const steps = stepsOf(ctx, shown, today, rateOf)
  const dates = Array.from(
    { length: length - now().getDate() },
    (_unused, index) => `${month}-${pad(now().getDate() + index + 1)}`,
  )
  const share = storeIds.length && !everyday.some((store) => shown.has(store.id)) ? 0 : 1
  const aheadBefore = project(balance, dates, steps, rateBefore, before.perDay * share)
  const aheadAfter = project(balance, dates, steps, rateAfter, after.perDay * share)
  dates.forEach((date, index) => {
    projection.push({ date, before: money(aheadBefore[index]), after: money(aheadAfter[index]), projected: true })
  })
  const strip = ({ perDay: _perDay, ...parts }: PlanParts & { perDay: number }): PlanParts => parts
  return {
    currency: ctx.budgetCurrency,
    month,
    today,
    changed: !sameDraft(draft, settings),
    before: strip(before),
    after: strip(after),
    projection,
    lowest_before: lowestOf(today, balance, dates, aheadBefore, steps),
    lowest_after: lowestOf(today, balance, dates, aheadAfter, steps),
    markers: steps.map((step) => ({ date: step.date, name: step.name, amount: money(step.amount), kind: step.kind })),
    goals: goalEffects(ctx, Number(before.put_aside), Number(after.put_aside), rateOf),
    skipped_no_rate: 0,
  }
}

/** Like the core: the whole draft in one write; zero clears a hand-entered month. */
export function mockApplyPlan(settings: Settings, draft: PlanDraft): Settings {
  checked(draft)
  if (sameDraft(draft, settings)) return settings
  const positive = (value: string | null | undefined) => (Number(value ?? 0) > 0 ? String(value) : null)
  if (
    Number(draft.savings_rate) !== Number(settings.savings_rate) ||
    draft.daily_budget_mode !== settings.daily_budget_mode
  )
    settings.budget_configured = true
  settings.savings_rate = draft.savings_rate
  settings.daily_budget_mode = draft.daily_budget_mode
  settings.manual_income = positive(draft.manual_income)
  settings.manual_expenses = positive(draft.manual_expenses)
  settings.carry_since = draft.carry_since ?? null
  return settings
}
