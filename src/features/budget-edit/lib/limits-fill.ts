import { type CategoryHistory, limitFromHistory } from './category-history'

/** Where «Как в октябре» and «По среднему» take each limit's sum from. */
export type LimitsFillSource = 'last' | 'average'

/** One limit and the sum it gets. */
export interface LimitFill {
  budget: Budget
  limit: string
}

/**
 * The monthly category limits set from history (board 528012): each to what its category spent last month or on
 * average over three, rounded like the editor's chips. A category with nothing to go by, or already at that sum, is
 * left as it is.
 */
export function limitsFill(
  budgets: readonly Budget[],
  histories: ReadonlyMap<string, CategoryHistory>,
  source: LimitsFillSource,
): LimitFill[] {
  return budgets.flatMap((budget) => {
    const target = budget.target
    if (budget.period !== 'month' || typeof target !== 'object' || !('category' in target)) return []
    const history = histories.get(target.category)
    const value = limitFromHistory(history ? (source === 'last' ? history.lastMonth : history.average) : 0)
    if (value <= 0 || value === Number(budget.limit)) return []
    return [{ budget, limit: String(value) }]
  })
}
