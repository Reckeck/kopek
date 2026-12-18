const POT_GOAL = 'pot:goal:'
const GOAL_STORE = 'goal:'

type GoalScopeOf = Pick<Goal, 'id' | 'active' | 'scope'>

/**
 * The goal a savings row of the month leads to (`money-goal`): a pot of a goal names it (`pot:goal:<id>`), a goal's
 * account row (`goal:<store>`) is the active goal that keeps that account; the fund and envelope pots have none.
 */
export function savingsGoalId(key: string, goals: readonly GoalScopeOf[]): string | null {
  if (key.startsWith(POT_GOAL)) return key.slice(POT_GOAL.length) || null
  if (!key.startsWith(GOAL_STORE)) return null
  const store = key.slice(GOAL_STORE.length)
  return goals.find((goal) => goal.active && goal.scope.store_ids.includes(store))?.id ?? null
}
