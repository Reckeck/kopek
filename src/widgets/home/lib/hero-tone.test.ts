import { describe, expect, it } from 'vitest'

import { heroState } from './hero-tone'

const daily = (leftToday: string, perDay: string, carry: string) =>
  ({ left_today: leftToday, per_day: perDay, carry }) as unknown as DailyBudget

const days = (lefts: number[]) =>
  lefts.map((left, index) => ({ date: `2026-11-${String(index + 1).padStart(2, '0')}`, left }))

describe('heroState', () => {
  it('is on pace with a carry from earlier days', () => {
    expect(heroState(daily('2840', '1900', '940'), days([50000, 30000, 10000]), '2026-11-02').tone).toBe('pace')
  })

  it('is tight when earlier days overspent', () => {
    const state = heroState(daily('1120', '1900', '-780'), days([50000, 20000, 1000]), '2026-11-02')
    expect(state).toEqual({ tone: 'tight', today: 1120, shortfall: 0, runsOut: null })
  })

  it('is short when the month ends below zero, and says the day the money runs out', () => {
    const state = heroState(daily('-300', '1900', '-2200'), days([5000, 1000, -2000, -5700]), '2026-11-02')
    expect(state).toEqual({ tone: 'short', today: 0, shortfall: 5700, runsOut: '2026-11-03' })
  })
})
