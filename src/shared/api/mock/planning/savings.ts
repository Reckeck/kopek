/**
 * «Копилки» (`list_savings`), shaped like `planning::savings`: the emergency fund, the goals and the envelopes
 * without a goal as one list of pots, each by currency, with what the put-aside rule gives it this month.
 */

import { mockEnvelopes } from '../catalog'
import { goalProgress, money } from './budget-calc'
import { emergencyStatus, fund } from './emergency'
import { goals } from './state'
import type { PlanningMockContext } from './state'

const pct = (saved: number, target: number | null) => (target && target > 0 ? money((saved / target) * 100) : null)

function part(currency: string, target: number | null, places: PotPlace[]): PartProgress {
  const saved = places.reduce((sum, place) => sum + Number(place.amount), 0)
  return {
    currency,
    saved: money(saved),
    target: target === null ? null : money(target),
    pct: pct(saved, target),
    places,
  }
}

const placeOf = (envelope: Envelope): PotPlace => ({
  store_id: envelope.store_id,
  envelope_id: envelope.id,
  amount: envelope.allocated,
})

/** A goal by currency, as `goal_parts`: every target with its envelopes, then what it holds without a target. */
export function goalParts(goal: Goal, savedWhole: number): PartProgress[] {
  const linked = mockEnvelopes.filter((entry) => entry.goal_id === goal.id)
  const parts = goal.parts ?? []
  if (!linked.length && !parts.length) {
    const target = Number(goal.target_amount)
    return [
      { ...part(goal.currency.toLowerCase(), target, []), saved: money(savedWhole), pct: pct(savedWhole, target) },
    ]
  }
  const of = (currency: string) => linked.filter((entry) => entry.asset.symbol.toLowerCase() === currency).map(placeOf)
  const targets = parts.length
    ? parts.map((item) => ({ currency: item.currency.toLowerCase(), target: Number(item.target_amount) }))
    : [{ currency: goal.currency.toLowerCase(), target: Number(goal.target_amount) }]
  const out = targets.map((item) => part(item.currency, item.target, of(item.currency)))
  for (const envelope of linked) {
    const currency = envelope.asset.symbol.toLowerCase()
    if (!out.some((item) => item.currency === currency)) out.push(part(currency, null, of(currency)))
  }
  return out
}

/** The rule without the lines of pots that are gone, as `live_rule`. */
export function liveRule(rule: PutAsideRule | null | undefined, hasFund: boolean): PutAsideRule {
  const exists = (key: string) =>
    key === 'fund'
      ? hasFund
      : key.startsWith('goal:')
        ? goals.some((goal) => `goal:${goal.id}` === key && goal.active)
        : mockEnvelopes.some((entry) => `envelope:${entry.id}` === key && !entry.goal_id)
  return { pots: (rule?.pots ?? []).filter((line) => exists(line.pot)) }
}

/** `pool` by the rule, as `split_put_aside`: fixed sums first, then shares of the whole, never above what is left. */
export function splitPutAside(rule: PutAsideRule, pool: number): Map<string, number> {
  let left = Math.max(0, pool)
  const out = new Map<string, number>(rule.pots.map((line) => [line.pot, 0]))
  const give = (key: string, asked: number) => {
    const got = Math.min(left, Math.max(0, asked))
    out.set(key, got)
    left -= got
  }
  for (const line of rule.pots) if (line.fixed != null) give(line.pot, Number(line.fixed))
  for (const line of rule.pots)
    if (line.fixed == null && line.share != null) give(line.pot, (pool * Number(line.share)) / 100)
  return out
}

export function checkRule(rule: PutAsideRule): string | null {
  const seen = new Set<string>()
  let shares = 0
  for (const line of rule.pots) {
    if (seen.has(line.pot)) return 'put-aside rule: a pot is listed twice'
    seen.add(line.pot)
    const share = line.share == null ? null : Number(line.share)
    const fixed = line.fixed == null ? null : Number(line.fixed)
    if (share !== null && fixed === null && share >= 0 && share <= 100) shares += share
    else if (!(share === null && fixed !== null && fixed >= 0))
      return 'put-aside rule: a pot takes either a share of 0–100% or a fixed sum'
  }
  return shares > 100 ? 'put-aside rule: the shares are above 100%' : null
}

/** The goal that is the fund gives its row to the fund, as `fold_fund_goal`. */
function foldFundGoal(pots: SavingsPot[], goalId: string | null) {
  const fundPot = pots.find((pot) => pot.kind === 'fund')
  const at = pots.findIndex((pot) => pot.kind === 'goal' && pot.id === goalId)
  if (!fundPot || at < 0) return
  const [goal] = pots.splice(at, 1)
  Object.assign(fundPot, {
    id: goal.id,
    deadline: goal.deadline,
    balances: goal.balances,
    month_planned: money(Number(fundPot.month_planned) + Number(goal.month_planned)),
  })
}

/** What the stored rule gives each pot of `pool`, with the pot's name: the month flow's «Отложить» rows. */
export function mockPotPlan(settings: Settings, pool: number): { key: string; name: string; amount: number }[] {
  const rule = liveRule(settings.put_aside, fund.scope.store_ids.length > 0)
  const nameOf = (key: string) =>
    goals.find((goal) => `goal:${goal.id}` === key)?.name ??
    mockEnvelopes.find((entry) => `envelope:${entry.id}` === key)?.name ??
    ''
  return [...splitPutAside(rule, pool)]
    .filter(([, amount]) => amount > 0)
    .map(([key, amount]) => ({ key, name: nameOf(key), amount }))
}

export function mockSavings(ctx: PlanningMockContext, settings: Settings, putAside: number): SavingsList {
  const unit = ctx.priceOf(ctx.budgetCurrency.toUpperCase()) || 1
  const rateOf = (symbol: string) => (ctx.priceOf(symbol.toUpperCase()) || 1) / unit
  const status = emergencyStatus(ctx)
  const hasFund = status.fund.scope.store_ids.length > 0
  const blank = { deadline: null, months_covered: null, target_months: null, month_planned: '0' }
  const pots: SavingsPot[] = []
  if (hasFund) {
    const target = status.e_mand ? Number(status.e_mand) * status.fund.target_months : null
    pots.push({
      ...blank,
      key: 'fund',
      kind: 'fund',
      id: null,
      name: '',
      total: status.total,
      target_total: target === null ? null : money(target),
      pct: pct(Number(status.total), target),
      balances: [
        part(
          ctx.budgetCurrency,
          null,
          status.stores.map((store) => ({ store_id: store.store_id, envelope_id: null, amount: store.value })),
        ),
      ],
      months_covered: status.months_covered,
      target_months: status.fund.target_months,
    })
  }
  for (const item of goalProgress(ctx)) {
    const targets = (item.goal.parts ?? []).length
      ? item.goal.parts.reduce((sum, entry) => sum + Number(entry.target_amount) * rateOf(entry.currency), 0)
      : Number(item.goal.target_amount) * rateOf(item.goal.currency)
    pots.push({
      ...blank,
      key: `goal:${item.goal.id}`,
      kind: 'goal',
      id: item.goal.id,
      name: item.goal.name,
      deadline: item.goal.deadline,
      total: money(Number(item.saved) * rateOf(item.goal.currency)),
      target_total: money(targets),
      pct: item.pct,
      balances: item.parts,
    })
  }
  for (const envelope of mockEnvelopes.filter((entry) => !entry.goal_id)) {
    const rate = rateOf(envelope.asset.symbol)
    const total = Number(envelope.allocated) * rate
    const target = envelope.target ? Number(envelope.target) : null
    pots.push({
      ...blank,
      key: `envelope:${envelope.id}`,
      kind: 'envelope',
      id: envelope.id,
      name: envelope.name,
      total: money(total),
      target_total: target === null ? null : money(target * rate),
      pct: pct(Number(envelope.allocated), target),
      balances: [part(envelope.asset.symbol.toLowerCase(), target, [placeOf(envelope)])],
    })
  }
  const rule = liveRule(settings.put_aside, hasFund)
  let assigned = 0
  for (const [key, amount] of splitPutAside(rule, putAside)) {
    const pot = pots.find((entry) => entry.key === key)
    if (!pot) continue
    pot.month_planned = money(amount)
    assigned += amount
  }
  const byCurrency = new Map<string, number>()
  const total = pots.reduce((sum, pot) => sum + Number(pot.total), 0)
  for (const pot of pots)
    for (const balance of pot.balances)
      if (Number(balance.saved))
        byCurrency.set(balance.currency, (byCurrency.get(balance.currency) ?? 0) + Number(balance.saved))
  foldFundGoal(pots, status.fund.goal_id)
  return {
    currency: ctx.budgetCurrency,
    total: money(total),
    by_currency: [...byCurrency].map(([currency, amount]) => ({ currency, amount: money(amount) })),
    put_aside: money(putAside),
    unassigned: money(Math.max(0, putAside - assigned)),
    rule,
    pots,
  }
}
