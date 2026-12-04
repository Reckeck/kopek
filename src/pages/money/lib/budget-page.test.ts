import { describe, expect, it } from 'vitest'

import {
  actionText,
  flexibleAverage,
  priciestDay,
  deltaPct,
  deltaTone,
  fillPct,
  heatLevel,
  splitIdle,
  structureScale,
  weekOffset,
  whereShares,
} from './budget-page'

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

describe('delta', () => {
  it('is the forecast against the usual month', () => {
    expect(deltaPct('16900', '7700')).toBe(119)
    expect(deltaPct('100', '0')).toBeNull()
  })

  it('is red above +15, green below -5, calm between', () => {
    expect(deltaTone(16)).toBe('bad')
    expect(deltaTone(15)).toBe('neutral')
    expect(deltaTone(-5)).toBe('neutral')
    expect(deltaTone(-6)).toBe('good')
    expect(deltaTone(null)).toBe('neutral')
  })
})

describe('structureScale', () => {
  const month = (patch: Partial<StructureMonth>): StructureMonth => ({
    month: '2026-11',
    fixed: '50',
    flexible: '30',
    put_aside: '20',
    income: '120',
    flexible_forecast: null,
    ...patch,
  })

  it('scales to the tallest column, income included', () => {
    expect(structureScale([month({}), month({ income: '90' })]).top).toBe(120)
  })

  it('adds the forecast above the shown month only', () => {
    const scale = structureScale([month({ flexible_forecast: '99' }), month({ flexible_forecast: '60' })])
    expect(scale.bars[0].forecast).toBe(0)
    expect(scale.bars[1].forecast).toBe(30)
    expect(scale.bars[1].current).toBe(true)
  })
})

describe('days and where', () => {
  it('grades the heat against the dearest day', () => {
    expect([0, 10, 30, 60, 100].map((value) => heatLevel(value, 100))).toEqual([0, 1, 2, 3, 4])
    expect(heatLevel(50, 0)).toBe(0)
  })

  it('starts the week on Monday', () => {
    expect(weekOffset('2026-12')).toBe(1)
    expect(weekOffset('2026-11')).toBe(6)
  })

  it('shares the income between the rows', () => {
    const shares = whereShares({
      income: '200',
      rows: [
        { kind: 'spent', value: '100' },
        { kind: 'left', value: '100' },
      ],
    })
    expect(shares.map((share) => share.pct)).toEqual([50, 50])
  })

  it('fills a bar to the limit and no more', () => {
    expect(fillPct('50', '100')).toBe(50)
    expect(fillPct('500', '100')).toBe(100)
    expect(fillPct('50', null)).toBe(0)
  })
})

describe('structure and days notes', () => {
  it('averages the flexible spending of the months before the shown one', () => {
    const month = (flexible: string) =>
      ({ month: 'm', fixed: '0', flexible, put_aside: '0', income: '0', flexible_forecast: null }) as StructureMonth
    expect(flexibleAverage([month('100'), month('300'), month('50')])).toBe(200)
    expect(flexibleAverage([month('50')])).toBeNull()
  })

  it('finds the dearest day among the lived ones', () => {
    const days = [1, 2, 3].map((day) => ({
      day,
      spent: String(day === 2 ? 90 : day === 3 ? 500 : 10),
      scheduled: false,
    }))
    expect(priciestDay(days, 2)?.day).toBe(2)
    expect(priciestDay(days, 0)).toBeNull()
  })
})

describe('where when the outflows exceed the income', () => {
  const where = {
    income: '100',
    rows: [
      { kind: 'spent', value: '120' },
      { kind: 'invested', value: '80' },
      { kind: 'left', value: '-100' },
    ],
  } as BudgetWhere

  it('swaps the negative rest for what was taken from earlier balances, as a row outside the strip', () => {
    const shares = whereShares(where)
    expect(shares.map((share) => [share.kind, share.value, share.segment])).toEqual([
      ['spent', 120, true],
      ['invested', 80, true],
      ['from_previous', 100, false],
    ])
  })

  it('measures every share against the outflows, never past 100', () => {
    const shares = whereShares(where)
    expect(shares.slice(0, 2).map((share) => share.pct)).toEqual([60, 40])
    expect(shares.every((share) => share.pct <= 100)).toBe(true)
  })
})

describe('splitIdle', () => {
  const row = (spent: string, limit: string | null) => ({ spent, limit }) as BudgetCategory
  it('folds only rows with no spending and no limit', () => {
    const rows = [row('5', null), row('0', null), row('0', '10')]
    expect(splitIdle(rows)).toEqual({ active: [rows[0], rows[2]], idle: [rows[1]] })
  })
})
