/**
 * Browser-mock half of analytics: reports and the calendar for `pnpm dev`.
 * Rough sums over the mock ledger in USD, enough to lay the screens out;
 * the real reports (rates by date, real terms, past valuations) live only in
 * the backend.
 */

export type { AnalyticsMockContext } from './flows'
export * from './entry'
export { mockInsights, mockOverview } from './overview'
export { mockBudgetActions } from './budget-actions'
export { mockBudgetOverview } from './budget-overview'
export { mockFlowRowDays, mockMonthFlow } from './month-flow'
export { mockMonthPace, mockNetWorthTrend } from './dashboard-tiles'
export { mockSpendingOverview } from './spending'
export { mockMonthBalance } from './month-balance'
export { mockSpendingByAccount } from './spending-by-account'
export { mockMoneyByCurrency } from './money-by-currency'
export { mockCapitalAt } from './capital-at'
export { mockCapitalChange } from './capital-change'
