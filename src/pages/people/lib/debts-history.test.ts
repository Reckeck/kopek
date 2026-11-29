import { describe, expect, it } from 'vitest'

import { type PersonMove, debtAgeDays, debtFacts, debtHistory, debtSince, lastMonths } from './debts-history'

const move = (contactId: string, at: string, change: number): PersonMove => ({
  contactId,
  at,
  effect: change > 0 ? 'lend' : 'collect',
  value: Math.abs(change),
  change,
})

describe('debts history', () => {
  it('lists the months up to today, oldest first, across a year', () => {
    expect(lastMonths('2026-02-10', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('walks each person back to every month end and adds the sides', () => {
    const nets = new Map([
      ['o', 5000],
      ['l', -15000],
    ])
    const moves = [
      move('o', '2026-11-02T10:00:00Z', 10000),
      move('o', '2026-11-16T10:00:00Z', -5000),
      move('l', '2026-11-20T10:00:00Z', -15000),
    ]
    const [october, november] = debtHistory(nets, moves, ['2026-10', '2026-11'])
    expect(october).toEqual({ month: '2026-10', owedToMe: 0, iOwe: 0, balance: 0 })
    expect(november).toEqual({ month: '2026-11', owedToMe: 5000, iOwe: 15000, balance: -10000 })
  })

  it('dates a debt from the move that opened it', () => {
    const now = Date.parse('2026-11-30T10:00:00Z')
    const own = [move('o', '2026-11-02T10:00:00Z', 10000), move('o', '2026-11-16T10:00:00Z', -5000)]
    expect(debtAgeDays(5000, own, now)).toBe(28)
    expect(debtAgeDays(620, [], now)).toBeNull()
  })

  it('dates a debt from the move that put it on its side', () => {
    const own = [
      move('oleg', '2026-09-01T10:00:00Z', 3000),
      move('oleg', '2026-09-10T10:00:00Z', -3000),
      move('oleg', '2026-10-12T10:00:00Z', 5000),
    ]
    expect(debtSince(5000, own)).toBe('2026-10-12T10:00:00Z')
    expect(debtSince(0, own)).toBeNull()
  })

  it("counts each person's debt operations and leaves out people without one", () => {
    const moves = [move('oleg', '2026-10-12T10:00:00Z', 5000), move('oleg', '2026-11-01T10:00:00Z', -1000)]
    const facts = debtFacts(
      new Map([
        ['oleg', 4000],
        ['mama', 500],
      ]),
      moves,
    )
    expect(facts.get('oleg')).toEqual({ count: 2, since: '2026-10-12T10:00:00Z' })
    expect(facts.has('mama')).toBe(false)
  })
})
