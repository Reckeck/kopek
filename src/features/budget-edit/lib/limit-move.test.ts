import { describe, expect, it } from 'vitest'

import { movedLimits, pickDonor } from './limit-move'

const budget = (id: string, limit: string, patch: Partial<Budget> = {}): Budget => ({
  id,
  active: true,
  target: { category: id },
  period: 'month',
  limit,
  currency: 'rub',
  warn: true,
  ...patch,
})
const status = (item: Budget, remaining: string) =>
  ({
    budget: item,
    spent: '0',
    remaining,
    used: '0',
    period_start: '',
    period_end: '',
    not_valued: false,
  }) as BudgetStatus

describe('pickDonor', () => {
  const cafe = budget('cafe', '8000')
  it('takes the monthly limit with the most left that covers the overspend', () => {
    const candidates = [
      { status: status(cafe, '-1800'), name: 'Кафе' },
      { status: status(budget('taxi', '4900'), '4900'), name: 'Транспорт' },
      { status: status(budget('food', '29000'), '7700'), name: 'Продукты' },
      { status: status(budget('fun', '2000'), '1000'), name: 'Развлечения' },
    ]
    expect(pickDonor(candidates, cafe, '1800')?.name).toBe('Продукты')
  })

  it('skips other currencies, weekly limits and the total, and says none when nothing covers it', () => {
    const candidates = [
      { status: status(budget('usd', '900', { currency: 'usd' }), '900'), name: 'USD' },
      { status: status(budget('week', '9000', { period: 'week' }), '9000'), name: 'Week' },
      { status: status(budget('total', '90000', { target: 'total' }), '50000'), name: 'Total' },
      { status: status(budget('taxi', '1000'), '500'), name: 'Транспорт' },
    ]
    expect(pickDonor(candidates, cafe, '1800')).toBeNull()
  })

  it('skips a limit that would drop to zero, which the core refuses', () => {
    const candidates = [{ status: status(budget('taxi', '1800'), '1800'), name: 'Транспорт' }]
    expect(pickDonor(candidates, cafe, '1800')).toBeNull()
    expect(
      pickDonor([{ status: status(budget('taxi', '1800.01'), '1800.01'), name: 'Транспорт' }], cafe, '1800')?.name,
    ).toBe('Транспорт')
  })
})

describe('movedLimits', () => {
  it('takes the amount from one limit and gives it to the other', () => {
    expect(movedLimits({ from: budget('taxi', '4900'), to: budget('cafe', '8000'), amount: '1800' })).toEqual({
      from: '3100',
      to: '9800',
    })
  })

  it('adds and subtracts exactly, with no float tail', () => {
    expect(movedLimits({ from: budget('taxi', '5000.10'), to: budget('cafe', '0.30'), amount: '1800.37' })).toEqual({
      from: '3199.73',
      to: '1800.67',
    })
  })
})
