/** The input of a limit as the core stores it: the edit form's base (a `Budget` carries an id on top). */
export function budgetInputOf(budget: Budget): BudgetInput {
  return {
    active: budget.active,
    target: budget.target,
    period: budget.period,
    limit: budget.limit,
    currency: budget.currency,
    warn: budget.warn,
  }
}
