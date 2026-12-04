/** The Budget page's «what to do» list (`get_budget_actions`) over the mock ledger, shaped like `budget_actions.rs`. */

import { accountStoreId, txLegs, txMeta } from '@/shared/lib/transactions'
import type { MockBasis } from '../period'
import { mockBudgetOverview, monthKeyOf } from './budget-overview'
import { money } from './flows'
import type { AnalyticsMockContext } from './flows'
import { automatedPayments, unautomatedRecurring } from './recurring'

const GROWTH_MONTHS = 3
const MONTHS = 6
const CODE_ORDER: BudgetActionCode[] = [
  'overspent',
  'forecast_over',
  'goal_behind',
  'recurring_unautomated',
  'growing_unlimited',
]

/** What the list reads besides the ledger: the planning mock's state. */
export interface BudgetActionSources {
  /** Month limits of the categories, in the flows' currency. */
  limits: ReadonlyMap<string, number>
  goals: GoalProgress[]
  automations: Automation[]
  /** `month|code|subject` entries. */
  dismissed: readonly string[]
}

export const dismissalKey = (month: string, code: BudgetActionCode, subject: string | null) =>
  `${month}|${code}|${subject ?? ''}`

const action = (
  code: BudgetActionCode,
  subject: [id: string, name: string],
  fields: Partial<BudgetAction>,
): BudgetAction => ({
  code,
  subject_id: subject[0],
  subject_name: subject[1],
  amount: null,
  limit: null,
  forecast: null,
  usual: null,
  extra: null,
  ...fields,
})

function categoryActions(overview: BudgetOverview, running: boolean): BudgetAction[] {
  return overview.categories.flatMap((row) => {
    const subject: [string, string] = [row.category_id, row.name]
    const [spent, forecast] = [Number(row.spent), Number(row.forecast)]
    if (row.limit !== null) {
      const limit = Number(row.limit)
      const over = spent > limit ? 'overspent' : running && forecast > limit ? 'forecast_over' : null
      if (!over) return []
      const amount = over === 'overspent' ? spent - limit : forecast - limit
      return [
        action(over, subject, { amount: money(amount), limit: row.limit, forecast: row.forecast, usual: row.avg3 }),
      ]
    }
    const series = (running ? row.months.slice(0, MONTHS - 1) : row.months).map(Number)
    let rises = 0
    for (
      let index = series.length - 1;
      index > 0 && series[index - 1] > 0 && series[index] > series[index - 1];
      index--
    ) {
      rises++
    }
    if (rises < GROWTH_MONTHS) return []
    const [first, last] = [series[series.length - 1 - rises], series[series.length - 1]]
    return [
      action('growing_unlimited', subject, {
        amount: money(last - first),
        usual: row.avg3,
        extra: { kind: 'growing', first: money(first), last: money(last), months: rises },
      }),
    ]
  })
}

/** Money put into the goal's wallets in `month`, valued in USD. */
function contributedIn(ctx: AnalyticsMockContext, stores: Set<string>, month: string): number {
  return ctx.transactions
    .filter((tx) => txMeta(tx).timestamp.slice(0, 7) === month)
    .flatMap((tx) => txLegs(tx))
    .filter((leg) => leg.role === 'principal' && stores.has(leg.store_id))
    .reduce((sum, leg) => sum + Number(leg.amount) * ctx.priceOf(leg.asset.symbol), 0)
}

function goalActions(
  ctx: AnalyticsMockContext,
  month: string,
  sources: BudgetActionSources,
  now: Date,
): BudgetAction[] {
  const thisMonth = monthKeyOf(now.getFullYear(), now.getMonth())
  if (month > thisMonth) return []
  const [year, monthNumber] = month.split('-').map(Number)
  const judged = month < thisMonth || now.getDate() * 2 >= new Date(year, monthNumber, 0).getDate()
  return sources.goals.flatMap((progress) => {
    const goal = progress.goal
    const stores = new Set(goal.scope.store_ids)
    const need = progress.need_per_month === null ? null : Number(progress.need_per_month)
    const commitment = goal.monthly_commitment === null ? null : Number(goal.monthly_commitment)
    const required = need === null && commitment === null ? null : Math.max(need ?? 0, commitment ?? 0)
    const put = Math.max(0, contributedIn(ctx, stores, month))
    const previous = [1, 2, 3].map((back) => contributedIn(ctx, stores, monthKeyOf(year, monthNumber - 1 - back)))
    const pace = previous.reduce((sum, value) => sum + Math.max(0, value), 0) / previous.length
    const monthGap = judged && required !== null ? Math.max(0, required - put) : 0
    const projectedMiss = Boolean(goal.deadline) && required !== null && required > 0 && pace < required
    if (monthGap === 0 && !projectedMiss) return []
    const planGap = Math.max(0, (need ?? 0) - (commitment ?? 0))
    const automated = sources.automations.some(
      (automation) =>
        automation.active &&
        'transfer' in automation.template &&
        stores.has(accountStoreId(automation.template.transfer.to) ?? ''),
    )
    return [
      action('goal_behind', [goal.id, goal.name], {
        amount: money(monthGap || planGap),
        extra: {
          kind: 'goal',
          need_per_month: need === null ? null : money(need),
          contributed: money(put),
          projected_miss: projectedMiss,
          automated,
        },
      }),
    ]
  })
}

function recurringActions(ctx: AnalyticsMockContext, month: string, sources: BudgetActionSources): BudgetAction[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const window = Array.from({ length: MONTHS }, (_unused, slot) => monthKeyOf(year, monthNumber - 1 - (MONTHS - slot)))
  const automated = automatedPayments(sources.automations, ctx.priceOf)
  return unautomatedRecurring(ctx, window, automated).map((found) =>
    action('recurring_unautomated', [found.payeeKey, found.payee], {
      amount: money(found.amount),
      extra: {
        kind: 'recurring',
        category_id: found.category,
        category_name: ctx.categories.find((entry) => entry.key === found.category)?.name ?? null,
        day: found.day,
        months: found.months,
      },
    }),
  )
}

export function mockBudgetActions(
  month: string,
  basis: MockBasis,
  ctx: AnalyticsMockContext,
  sources: BudgetActionSources,
  now = new Date(),
): BudgetAction[] {
  const overview = mockBudgetOverview(month, basis, ctx, sources.limits)
  const running = monthKeyOf(now.getFullYear(), now.getMonth()) === month
  return [
    ...categoryActions(overview, running),
    ...goalActions(ctx, month, sources, now),
    ...recurringActions(ctx, month, sources),
  ]
    .filter((entry) => !sources.dismissed.includes(dismissalKey(month, entry.code, entry.subject_id)))
    .sort(
      (left, right) =>
        CODE_ORDER.indexOf(left.code) - CODE_ORDER.indexOf(right.code) ||
        Number(right.amount ?? 0) - Number(left.amount ?? 0),
    )
}
