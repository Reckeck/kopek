import { describe, expect, it } from 'vitest'

import { savingsGoalId } from './savings-goal'

const goal = (id: string, stores: string[], active = true): Pick<Goal, 'id' | 'active' | 'scope'> => ({
  id,
  active,
  scope: { store_ids: stores, include_children: false },
})

describe('savingsGoalId', () => {
  const goals = [goal('trip', ['s-trip']), goal('old', ['s-old'], false)]

  it('reads the goal of a pot tied to a goal', () => {
    expect(savingsGoalId('pot:goal:trip', goals)).toBe('trip')
  })

  it('finds the active goal that keeps the store of a goal row', () => {
    expect(savingsGoalId('goal:s-trip', goals)).toBe('trip')
  })

  it('has no goal for an inactive goal, a fund or an envelope pot', () => {
    expect(savingsGoalId('goal:s-old', goals)).toBeNull()
    expect(savingsGoalId('pot:fund', goals)).toBeNull()
    expect(savingsGoalId('pot:envelope:e1', goals)).toBeNull()
  })
})
