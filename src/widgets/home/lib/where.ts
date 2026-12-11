/**
 * «Куда ушли деньги» (board 459404): the month's spending against the limits, the largest first, every bar on
 * one scale (the largest spent or limit of the rows), so the bars compare across categories.
 */

export interface WhereRow {
  id: string
  category: string
  spent: number
  limit: number
  currency: string
  /** Share of the limit, in percent (`used` × 100). */
  pct: number
  over: boolean
  /** Where the limit sits on the shared scale, in percent. */
  marker: number
  /** The bar's fill up to the limit and the red part past it, in percent of the bar. */
  fill: number
  overrun: number
}

export interface WhereSummary {
  /** The `total` limit, when one is set. */
  total: { spent: number; limit: number; currency: string } | null
  rows: WhereRow[]
  /** Categories past their limit, for the subtitle. */
  overNames: string[]
}

const MAX_ROWS = 4

export function buildWhere(statuses: BudgetStatus[]): WhereSummary {
  const active = statuses.filter((status) => status.budget.active)
  const totalStatus = active.find((status) => status.budget.target === 'total')
  const picked = active
    .flatMap((status) => {
      const target = status.budget.target
      if (target === 'total' || !('category' in target)) return []
      const spent = Number(status.spent)
      const limit = Number(status.budget.limit)
      return [{ status, category: target.category, spent, limit, over: spent > limit && limit > 0 }]
    })
    .sort((left, right) => right.spent - left.spent)
    .slice(0, MAX_ROWS)
  const scale = Math.max(...picked.map((row) => Math.max(row.spent, row.limit)), 0) || 1
  const rows = picked.map(({ status, category, spent, limit, over }) => ({
    id: status.budget.id,
    category,
    spent,
    limit,
    currency: status.budget.currency,
    pct: Number(status.used) * 100,
    over,
    marker: (limit / scale) * 100,
    fill: (Math.max(0, Math.min(spent, limit)) / scale) * 100,
    overrun: over ? ((spent - limit) / scale) * 100 : 0,
  }))
  return {
    total: totalStatus
      ? {
          spent: Number(totalStatus.spent),
          limit: Number(totalStatus.budget.limit),
          currency: totalStatus.budget.currency,
        }
      : null,
    rows,
    overNames: rows.filter((row) => row.over).map((row) => row.category),
  }
}
