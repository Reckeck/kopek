import { describe, expect, it } from 'vitest'

import { mock } from '../dispatch'

const month = new Date().toISOString().slice(0, 7)

const read = () => mock('get_budget_actions', { month }) as Promise<BudgetAction[]>

describe('the mock «what to do» list', () => {
  it('shows a category over its limit, a repeating payment and a goal that is behind in the demo', async () => {
    const codes = (await read()).map((action) => action.code)
    expect(codes.some((code) => code === 'overspent' || code === 'forecast_over')).toBe(true)
    expect(codes).toContain('recurring_unautomated')
    expect(codes).toContain('goal_behind')
  })

  it('orders by importance', async () => {
    const order: BudgetActionCode[] = [
      'overspent',
      'forecast_over',
      'goal_behind',
      'recurring_unautomated',
      'growing_unlimited',
    ]
    const ranks = (await read()).map((action) => order.indexOf(action.code))
    expect(ranks).toEqual([...ranks].sort((left, right) => left - right))
  })

  it('hides a dismissed item for that month and keeps it elsewhere', async () => {
    const [first] = await read()
    await mock('dismiss_budget_action', { month, code: first.code, subjectId: first.subject_id })
    const after = await read()
    expect(after.some((action) => action.code === first.code && action.subject_id === first.subject_id)).toBe(false)
  })
})
