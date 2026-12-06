/**
 * What the month's put-aside gives every pot in the plan's preview, shaped like `pot_effects` of `plan_preview.rs`:
 * the rule's split (the emergency fund among the pots), or — with no rule — the open goals by what each asks.
 */

import { mockEnvelopes } from '../catalog'
import { goalProgress, money } from './budget-calc'
import { emergencyStatus } from './emergency'
import { splitPutAside } from './savings'
import { now } from './state'
import type { PlanningMockContext } from './state'

const pad = (value: number) => String(value).padStart(2, '0')

function reachMonth(left: number, adds: number): string | null {
  if (adds <= 0) return null
  const months = Math.min(1200, Math.max(1, Math.ceil(left / adds)))
  const at = new Date(now().getFullYear(), now().getMonth() + months - 1, 1)
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}`
}

/** How a month's put-aside goes to the pots, as `allocation`: the rule, else the open goals by what each asks. */
function allocation(ctx: PlanningMockContext, rule: PutAsideRule, pool: number, rateOf: (symbol: string) => number) {
  if (rule.pots.length) return splitPutAside(rule, pool)
  const open = goalProgress(ctx)
    .map((item) => {
      const left = Number(item.goal.target_amount) - Number(item.saved)
      const asks = Number(item.goal.monthly_commitment ?? item.need_per_month ?? 0) || left / 12
      return { key: `goal:${item.goal.id}`, left, weight: asks * rateOf(item.goal.currency) }
    })
    .filter((entry) => entry.left > 0 && entry.weight > 0)
  const total = open.reduce((sum, entry) => sum + entry.weight, 0)
  return new Map(open.map((entry) => [entry.key, (Math.max(0, pool) * entry.weight) / total]))
}

interface PotTarget {
  id: string
  name: string
  currency: string
  left: number | null
}

function potTarget(ctx: PlanningMockContext, key: string): PotTarget | null {
  if (key === 'fund') return { id: 'fund', name: '', currency: ctx.budgetCurrency, left: null }
  if (key.startsWith('goal:')) {
    const item = goalProgress(ctx).find((entry) => `goal:${entry.goal.id}` === key)
    if (!item) return null
    const target =
      Number(item.pct) > 0 ? (Number(item.saved) / Number(item.pct)) * 100 : Number(item.goal.target_amount)
    return {
      id: item.goal.id,
      name: item.goal.name,
      currency: item.goal.currency,
      left: Math.max(0, target - Number(item.saved)),
    }
  }
  const envelope = mockEnvelopes.find((entry) => `envelope:${entry.id}` === key)
  if (!envelope) return null
  const left = envelope.target ? Math.max(0, Number(envelope.target) - Number(envelope.allocated)) : null
  return { id: envelope.id, name: envelope.name, currency: envelope.asset.symbol.toLowerCase(), left }
}

export function potEffects(
  ctx: PlanningMockContext,
  before: { pool: number; rule: PutAsideRule },
  after: { pool: number; rule: PutAsideRule },
  rateOf: (symbol: string) => number,
): GoalEffect[] {
  const fund = emergencyStatus(ctx)
  // The goal that is the fund is the fund's row, as `fold_fund_line`.
  const goalKey = fund.fund.goal_id ? `goal:${fund.fund.goal_id}` : null
  const linked = goalKey ? potTarget(ctx, goalKey) : null
  const folded = (side: Map<string, number>) => {
    if (!goalKey || !linked) return side
    const out = new Map<string, number>()
    for (const [key, amount] of side) {
      const pot = key === goalKey ? 'fund' : key
      out.set(pot, (out.get(pot) ?? 0) + amount)
    }
    return out
  }
  const was = folded(allocation(ctx, before.rule, before.pool, rateOf))
  const will = folded(allocation(ctx, after.rule, after.pool, rateOf))
  const out: GoalEffect[] = []
  for (const key of new Set([...will.keys(), ...was.keys()])) {
    const open = key === 'fund' && linked?.left ? { ...linked, name: '' } : null
    const pot = open ?? potTarget(ctx, key)
    if (!pot || (pot.left !== null && pot.left <= 0)) continue
    const adds = (amount: number) => {
      const value = amount / rateOf(pot.currency)
      return pot.left === null ? value : Math.min(pot.left, value)
    }
    const [addsBefore, addsAfter] = [adds(was.get(key) ?? 0), adds(will.get(key) ?? 0)]
    const month = Number(fund.e_mand ?? 0)
    const added = addsAfter * rateOf(pot.currency)
    out.push({
      pot: key,
      goal_id: pot.id,
      name: pot.name,
      currency: pot.currency,
      adds_before: money(addsBefore),
      adds_after: money(addsAfter),
      reach_before: pot.left === null ? null : reachMonth(pot.left, addsBefore),
      reach_after: pot.left === null ? null : reachMonth(pot.left, addsAfter),
      months_covered: key === 'fund' && month > 0 ? money((Number(fund.total) + added) / month) : null,
    })
  }
  return out
}
