import { describe, expect, it } from 'vitest'

import { placeOf, potCurrencies, potLines, potStatus } from './savings-view'

const part = (currency: string, saved: string, target: string | null, store = ''): PartProgress => ({
  currency,
  saved,
  target,
  pct: target ? String((Number(saved) / Number(target)) * 100) : null,
  places: store ? [{ store_id: store, envelope_id: 'env', amount: saved }] : [],
})
const pot = (over: Partial<SavingsPot>): SavingsPot => ({
  key: 'goal:trip',
  kind: 'goal',
  id: 'trip',
  name: 'Trip',
  deadline: null,
  total: '0',
  target_total: null,
  pct: null,
  balances: [],
  months_covered: null,
  target_months: null,
  month_planned: '0',
  ...over,
})

describe('potStatus', () => {
  it('reads the fund in months covered of the months it aims at', () => {
    expect(potStatus(pot({ kind: 'fund', months_covered: '3.1', target_months: 6 }))).toEqual({
      kind: 'fund',
      months: 3.1,
      target: 6,
    })
  })
  it('reads a pot with a target as a percent and the month of its deadline', () => {
    expect(potStatus(pot({ pct: '41.4', deadline: '2027-03-01T00:00:00Z' }))).toEqual({
      kind: 'target',
      pct: 41,
      deadline: { year: 2027, month: 3 },
    })
  })
  it('reads a pot without a target as plain', () => {
    expect(potStatus(pot({ kind: 'envelope' }))).toEqual({ kind: 'plain' })
  })
})

describe('potLines', () => {
  it('gives a line per currency, each percent its own', () => {
    const lines = potLines(
      pot({ balances: [part('usd', '820', '2000'), part('thb', '21000', '50000'), part('eur', '5', null)] }),
      'rub',
    )
    expect(lines.map((line) => [line.currency, line.pct])).toEqual([
      ['usd', 41],
      ['thb', 42],
      ['eur', null],
    ])
  })
  it('gives the fund one line in the budget currency, capped at a full bar', () => {
    const lines = potLines(
      pot({
        kind: 'fund',
        total: '400000',
        target_total: '360000',
        pct: '111',
        balances: [part('rub', '400000', null)],
      }),
      'RUB',
    )
    expect(lines).toEqual([{ currency: 'rub', saved: '400000', target: '360000', pct: 100, goal: false }])
  })
  it("adds the targets of the goal that is the fund under the fund's line", () => {
    const lines = potLines(
      pot({
        kind: 'fund',
        id: 'goal-1',
        total: '400000',
        target_total: '360000',
        pct: '111',
        balances: [part('usd', '473', '5000'), part('eur', '10', null)],
      }),
      'RUB',
    )
    expect(lines.map((line) => [line.currency, line.goal, line.target])).toEqual([
      ['rub', false, '360000'],
      ['usd', true, '5000'],
    ])
  })
})

describe('where a currency is kept', () => {
  const trip = pot({ balances: [part('usd', '820', '2000', 'wise'), part('thb', '0', '50000')] })
  it('lists the currencies and finds the account of the one already held', () => {
    expect(potCurrencies(trip)).toEqual(['usd', 'thb'])
    expect(placeOf(trip, 'USD')).toBe('wise')
    expect(placeOf(trip, 'thb')).toBeNull()
    expect(placeOf(null, 'usd')).toBeNull()
  })
})
