import { describe, expect, it } from 'vitest'

import { actionText } from './budget-page'

const action = (patch: Partial<BudgetAction>): BudgetAction => ({
  code: 'overspent',
  subject_id: 'cafe',
  subject_name: 'Cafe',
  amount: '1800',
  limit: '8000',
  forecast: '16900',
  usual: '7700',
  extra: null,
  ...patch,
})

describe('actionText', () => {
  it('names the forecast of an overspent category', () => {
    const text = actionText(action({}), 'Кафе')
    expect(text.titleKey).toBe('budgetPage.todo.overspent.title')
    expect(text.reasonKey).toBe('budgetPage.todo.overspent.reason')
    expect(text.parts.forecast).toEqual({ kind: 'money', value: '16900' })
    expect(text.parts.name).toEqual({ kind: 'text', value: 'Кафе' })
  })

  it('falls back to the short reason without a forecast', () => {
    expect(actionText(action({ forecast: null }), 'Кафе').reasonKey).toBe('budgetPage.todo.overspent.reasonShort')
  })

  it('reads the growth of a category without a limit', () => {
    const text = actionText(
      action({ code: 'growing_unlimited', extra: { kind: 'growing', first: '800', last: '2900', months: 4 } }),
      'Здоровье',
    )
    expect(text.parts.months).toEqual({ kind: 'text', value: 4 })
    expect(text.parts.last).toEqual({ kind: 'money', value: '2900' })
  })

  it('tells an automated goal from one without a transfer', () => {
    const goal = (automated: boolean) =>
      actionText(
        action({
          code: 'goal_behind',
          extra: { kind: 'goal', need_per_month: '25000', contributed: '15000', projected_miss: true, automated },
        }),
        'Подушка',
      )
    expect(goal(true).reasonKey).toBe('budgetPage.todo.goal.reasonAutomated')
    expect(goal(false).reasonKey).toBe('budgetPage.todo.goal.reason')
  })

  it('carries the day and the months of a recurring payment', () => {
    const text = actionText(
      action({
        code: 'recurring_unautomated',
        amount: '399',
        extra: { kind: 'recurring', category_id: null, category_name: null, day: 15, months: 6 },
      }),
      'Музыка',
    )
    expect(text.parts.day).toEqual({ kind: 'text', value: 15 })
    expect(text.parts.months).toEqual({ kind: 'text', value: 6 })
  })
})
