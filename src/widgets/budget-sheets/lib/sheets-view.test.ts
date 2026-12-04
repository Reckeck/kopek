import { describe, expect, it } from 'vitest'

import { firstBehind, formulaShares, goalStatus, monthGone, planFormula, usualLimit } from './sheets-view'

const DAY = 24 * 60 * 60 * 1000
const START = Date.parse('2026-01-01T00:00:00Z')
const NOW = START + 100 * DAY

function progress(partial: { active?: boolean; saved: string; planned?: string | null; id?: string }): GoalProgress {
  return {
    goal: {
      id: partial.id ?? 'g',
      active: partial.active ?? true,
      target_amount: '1000',
      starts_at: '2026-01-01T00:00:00Z',
      deadline: null,
    },
    saved: partial.saved,
    planned_now: partial.planned ?? '500',
    forecast: null,
  } as unknown as GoalProgress
}

describe('usualLimit', () => {
  it('rounds to the nearest hundred', () => {
    expect(usualLimit(2_900)).toBe(2_900)
    expect(usualLimit(7_140)).toBe(7_100)
    expect(usualLimit(7_160)).toBe(7_200)
  })
  it('is at least a hundred and zero without history', () => {
    expect(usualLimit(20)).toBe(100)
    expect(usualLimit(0)).toBe(0)
    expect(usualLimit(Number.NaN)).toBe(0)
  })
})

describe('planFormula', () => {
  const pool = { income: '150000', planned_fixed: '51400', savings: '30000' }
  it('is income − fixed − put aside', () => {
    expect(planFormula(pool)).toEqual({ income: 150_000, fixed: 51_400, savings: 30_000, flexible: 68_600 })
  })
  it('is null without a pool', () => {
    expect(planFormula(null)).toBeNull()
  })
  it('shares the income between the parts and draws nothing below zero', () => {
    const shares = formulaShares({ income: 100, fixed: 60, savings: 60, flexible: -20 })
    expect(shares.map((share) => share.key)).toEqual(['fixed', 'savings', 'flexible'])
    expect(shares[2]?.percent).toBe(0)
    expect(shares[0]?.percent).toBeCloseTo(50)
  })
})

describe('goalStatus', () => {
  it('is paused for an inactive goal', () => {
    expect(goalStatus(progress({ active: false, saved: '0' }), NOW)).toEqual({ kind: 'paused' })
  })
  it('is on schedule at or above the plan', () => {
    expect(goalStatus(progress({ saved: '500' }), NOW)).toEqual({ kind: 'ok' })
  })
  it('is behind by the sum short of the plan', () => {
    expect(goalStatus(progress({ saved: '300' }), NOW)).toEqual({ kind: 'behind', lag: 200 })
  })
  it('ignores a lag within one percent of the target', () => {
    expect(goalStatus(progress({ saved: '495' }), NOW)).toEqual({ kind: 'ok' })
  })
  it('finds the first behind goal', () => {
    const goals = [
      progress({ id: 'a', saved: '600' }),
      progress({ id: 'b', saved: '100' }),
      progress({ id: 'c', saved: '0' }),
    ]
    expect(firstBehind(goals, NOW)?.goal.id).toBe('b')
    expect(firstBehind([goals[0] as GoalProgress], NOW)).toBeNull()
  })
})

describe('monthGone', () => {
  it('is whole for a closed month and none for one to come', () => {
    expect(monthGone('2026-11', '2026-12-05')).toBe(100)
    expect(monthGone('2027-01', '2026-12-05')).toBe(0)
  })
  it('is the days gone of the running month', () => {
    expect(monthGone('2026-12', '2026-12-31')).toBe(100)
    expect(monthGone('2026-12', '2026-12-16')).toBeCloseTo((16 / 31) * 100)
  })
})
