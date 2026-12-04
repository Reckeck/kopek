/** Commands: the Budget page's «what to do» list and its dismissals (budget rework B2). */

import { mockBudgetActions } from './analytics'
import { dismissalKey } from './analytics/budget-actions'
import { resolve } from './core'
import type { MockCommands } from './core'
import { mockTransactions, priceOf } from './demo'
import { mockTransactionFrom } from './ledger'
import { analyticsContext } from './market'
import type { MockBasis } from './period'
import { goalProgress } from './planning/budget-calc'
import { automations, budgets } from './planning/state'
import { mockSettings } from './vault-data'

/** The active month category limits in the flows' currency (USD, like every mock flow). */
export function categoryLimits(): Map<string, number> {
  const limits = new Map<string, number>()
  for (const budget of budgets) {
    if (!budget.active || budget.period !== 'month' || typeof budget.target !== 'object') continue
    if (!('category' in budget.target)) continue
    const usd = Number(budget.limit) * priceOf(budget.currency.toUpperCase())
    limits.set(budget.target.category, (limits.get(budget.target.category) ?? 0) + usd)
  }
  return limits
}

export const budgetActionCommands: MockCommands = {
  get_budget_actions: ({ args }) => {
    const context = analyticsContext()
    const basis = (args?.basis as MockBasis | null | undefined) ?? 'period'
    const goals = goalProgress({
      ...context,
      transactions: mockTransactions,
      transactionFrom: (input, ts) =>
        mockTransactionFrom({ ...input, common: { ...input.common, timestamp: ts } } as TransactionInput, priceOf),
      budgetCurrency: context.currency,
    })
    return resolve(
      mockBudgetActions(String(args?.month), basis, context, {
        limits: categoryLimits(),
        goals,
        automations,
        dismissed: mockSettings.dismissed_budget_actions ?? [],
      }),
    )
  },
  dismiss_budget_action: ({ args }) => {
    const key = dismissalKey(
      String(args?.month),
      args?.code as BudgetActionCode,
      (args?.subjectId as string | null | undefined) ?? null,
    )
    const stored = mockSettings.dismissed_budget_actions ?? []
    if (!stored.includes(key)) mockSettings.dismissed_budget_actions = [...stored, key]
    return resolve(null)
  },
}
