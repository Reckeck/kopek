import { describe, expect, it } from 'vitest'

import {
  addMonths,
  goalEnd,
  goalForecast,
  goalMoves,
  goalNet,
  monthsBetween,
  savedSeries,
  type GoalMove,
} from './goal-view'

const RUB: AssetRef = { symbol: 'RUB', name: 'Rouble', coingecko_id: null, chain: null, contract: null, quote: 'rub' }

const meta = (id: string, timestamp: string) => ({ id, timestamp }) as unknown as TxMeta

function transfer(id: string, timestamp: string, from: string, to: string, amount: string): Transaction {
  return {
    transfer: {
      meta: meta(id, timestamp),
      from: { store: from },
      to: { store: to },
      asset: RUB,
      amount,
      fee: null,
      price: null,
    },
  } as unknown as Transaction
}

function goalProgress(overrides: Partial<GoalProgress> = {}, goal: Partial<Goal> = {}): GoalProgress {
  return {
    goal: {
      id: 'g1',
      name: 'Отпуск',
      active: true,
      target_amount: '180000',
      currency: 'RUB',
      starts_at: '2026-05-01T00:00:00Z',
      deadline: '2027-07-01T00:00:00Z',
      priority: 3,
      monthly_commitment: null,
      scope: { store_ids: ['piggy'], include_children: true },
      created_at: '2026-05-01T00:00:00Z',
      scenario_id: null,
      expected_return: null,
      parts: [],
      ...goal,
    },
    saved: '48000',
    contributed: '48000',
    fx_gain: '0',
    pct: '26.7',
    months_total: 15,
    months_left: 8,
    need_per_month: '16500',
    realistic: false,
    issues: [],
    forecast: null,
    accumulating: true,
    planned_now: null,
    deposits: 2,
    parts: [],
    ...overrides,
  }
}

describe('months', () => {
  it('counts and shifts across years', () => {
    expect(monthsBetween('2026-05', '2027-07')).toBe(14)
    expect(monthsBetween('2026-11', '2026-05')).toBe(-6)
    expect(addMonths('2026-11', 2)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })
})

describe('goalNet', () => {
  const scope = new Set(['piggy'])
  it('takes what came into the goal wallet in its currency', () => {
    expect(goalNet(transfer('t1', '2026-11-05T09:00:00Z', 'card', 'piggy', '10000'), scope, 'rub')).toBe(10000)
    expect(goalNet(transfer('t2', '2026-11-06T09:00:00Z', 'piggy', 'card', '2000'), scope, 'RUB')).toBe(-2000)
  })
  it('is unknown for another asset and nothing for other wallets', () => {
    expect(goalNet(transfer('t3', '2026-11-06T09:00:00Z', 'card', 'piggy', '5'), scope, 'EUR')).toBeNull()
    expect(goalNet(transfer('t4', '2026-11-06T09:00:00Z', 'card', 'cash', '5'), scope, 'RUB')).toBeNull()
  })
})

describe('savedSeries', () => {
  it('walks back from today less what came in later', () => {
    const moves = goalMoves(
      [
        transfer('t1', '2026-11-05T09:00:00Z', 'card', 'piggy', '10000'),
        transfer('t2', '2026-10-20T09:00:00Z', 'card', 'piggy', '8000'),
      ],
      new Set(['piggy']),
      'RUB',
    )
    const series = savedSeries(48000, '2026-09', '2026-11', moves)
    expect(series).toEqual([
      { month: '2026-09', value: 30000 },
      { month: '2026-10', value: 38000 },
      { month: '2026-11', value: 48000 },
    ])
  })
  it('never goes under zero', () => {
    const moves: GoalMove[] = [
      { tx: transfer('t1', '2026-11-05T09:00:00Z', 'a', 'b', '1'), month: '2026-11', amount: 9000 },
    ]
    expect(savedSeries(1000, '2026-10', '2026-11', moves)[0].value).toBe(0)
  })
})

describe('goalForecast', () => {
  it('takes the core date and the pace it implies', () => {
    const forecast = goalForecast(goalProgress({ forecast: '2028-01-15' }), [], '2026-11')
    expect(forecast.reachBy).toBe('2028-01')
    expect(forecast.pace).toBeCloseTo(132000 / 14)
    expect(forecast.behind).toBe(true)
  })
  it('averages the last months without a core date', () => {
    const moves: GoalMove[] = [
      { tx: transfer('t1', '2026-11-05T09:00:00Z', 'a', 'b', '1'), month: '2026-11', amount: 10000 },
      { tx: transfer('t2', '2026-10-20T09:00:00Z', 'a', 'b', '1'), month: '2026-10', amount: 8000 },
      { tx: transfer('t3', '2026-06-20T09:00:00Z', 'a', 'b', '1'), month: '2026-06', amount: 30000 },
    ]
    const forecast = goalForecast(goalProgress(), moves, '2026-11')
    expect(forecast.pace).toBe(6000)
    expect(forecast.reachBy).toBe('2028-09')
  })
  it('is done once the target is saved', () => {
    expect(goalForecast(goalProgress({ saved: '180000' }), [], '2026-11')).toMatchObject({ done: true, behind: false })
  })
})

describe('goalEnd', () => {
  it('runs to the deadline, else the forecast, never before next month', () => {
    const progress = goalProgress()
    const forecast = goalForecast(progress, [], '2026-11')
    expect(goalEnd(progress, forecast, '2026-11')).toBe('2027-07')
    const open = goalProgress({}, { deadline: null })
    expect(goalEnd(open, { ...forecast, reachBy: '2027-03' }, '2026-11')).toBe('2027-03')
    expect(goalEnd(goalProgress({}, { deadline: '2026-01-01' }), forecast, '2026-11')).toBe('2026-12')
  })
})
