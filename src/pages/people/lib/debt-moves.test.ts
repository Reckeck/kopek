import { describe, expect, it } from 'vitest'

import { type DebtMove, debtStats } from './debt-moves'

const move = (at: string, effect: DebtEffect, value: number): DebtMove => ({
  at,
  effect,
  value,
  change: (effect === 'lend' || effect === 'repay' ? 1 : -1) * value,
})

describe('debt stats', () => {
  it('counts the loans and pays them back first in, first out', () => {
    const stats = debtStats([
      move('2026-11-01T10:00:00Z', 'lend', 100),
      move('2026-11-05T10:00:00Z', 'lend', 100),
      move('2026-11-11T10:00:00Z', 'collect', 150),
    ])
    expect(stats.lentCount).toBe(2)
    expect(stats.lentSum).toBe(200)
    // 100 back after 10 days, 50 after 6: weighted by the amount.
    expect(stats.returnDays).toBe(Math.round((100 * 10 + 50 * 6) / 150))
  })

  it('has no return time before anything came back', () => {
    expect(debtStats([move('2026-11-01T10:00:00Z', 'lend', 100)]).returnDays).toBeNull()
  })
})
