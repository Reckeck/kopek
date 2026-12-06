/** What a sentence needs to name: a sum (drawn by `Money`, never formatted here) or a plain word or number. */
export type SentencePart = { kind: 'money'; value: string } | { kind: 'text'; value: string | number }

export interface ActionText {
  titleKey: string
  reasonKey: string
  parts: Record<string, SentencePart>
}

const money = (value: string | null | undefined): SentencePart => ({ kind: 'money', value: value ?? '0' })
const text = (value: string | number): SentencePart => ({ kind: 'text', value })

/** The i18n keys and the parts of the two lines of an item of «Что сделать»; `name` is the category, goal or payee as the screen names it. */
export function actionText(action: BudgetAction, name: string): ActionText {
  const extra = action.extra
  const base = { name: text(name), limit: money(action.limit), usual: money(action.usual) }
  switch (action.code) {
    case 'overspent':
      return {
        titleKey: 'budgetPage.todo.overspent.title',
        reasonKey: action.forecast ? 'budgetPage.todo.overspent.reason' : 'budgetPage.todo.overspent.reasonShort',
        parts: { ...base, amount: money(action.amount), forecast: money(action.forecast) },
      }
    case 'forecast_over':
      return {
        titleKey: 'budgetPage.todo.forecast.title',
        reasonKey: 'budgetPage.todo.forecast.reason',
        parts: { ...base, forecast: money(action.forecast), amount: money(action.amount) },
      }
    case 'growing_unlimited':
      return {
        titleKey: 'budgetPage.todo.growing.title',
        reasonKey: 'budgetPage.todo.growing.reason',
        parts:
          extra?.kind === 'growing'
            ? { ...base, months: text(extra.months), first: money(extra.first), last: money(extra.last) }
            : { ...base, months: text(0), first: money(null), last: money(action.amount) },
      }
    case 'goal_behind': {
      const goal = extra?.kind === 'goal' ? extra : null
      return {
        titleKey: 'budgetPage.todo.goal.title',
        reasonKey: goal?.automated ? 'budgetPage.todo.goal.reasonAutomated' : 'budgetPage.todo.goal.reason',
        parts: { ...base, need: money(goal?.need_per_month ?? action.amount), done: money(goal?.contributed) },
      }
    }
    case 'recurring_unautomated': {
      const recurring = extra?.kind === 'recurring' ? extra : null
      return {
        titleKey: 'budgetPage.todo.recurring.title',
        reasonKey: 'budgetPage.todo.recurring.reason',
        parts: {
          ...base,
          amount: money(action.amount),
          months: text(recurring?.months ?? 0),
          day: text(recurring?.day ?? 0),
        },
      }
    }
  }
}
