import { describe, expect, it } from 'vitest'

import { balanceLine } from './balance-line'

const store = (extra: Partial<Store> = {}) =>
  ({ id: 'card', name: 'Тинькофф', kind: 'bank', liability: null, ...extra }) as Store
const month = (inflow: string, outflow: string): StoreMonthRow => ({ month: '2026-11', inflow, outflow, tx_count: 1 })

describe('balanceLine', () => {
  it('names the current month inflow and outflow', () => {
    expect(balanceLine(store(), [month('1', '2'), month('150000', '98000')])).toEqual({
      kind: 'flow',
      month: '2026-11',
      inflow: 150000,
      outflow: 98000,
    })
  })

  it('leaves out a side that did not move', () => {
    expect(balanceLine(store(), [month('0', '6200')])).toMatchObject({ inflow: null, outflow: 6200 })
  })

  it('is empty for a quiet month or no rows', () => {
    expect(balanceLine(store(), [month('0', '0')])).toBeNull()
    expect(balanceLine(store(), [])).toBeNull()
  })

  it('gives a loan its rate and payment instead', () => {
    const loan = store({
      kind: 'liability',
      liability: { kind: 'mortgage', rate: '9.2', limit: null, due_day: 28, monthly_payment: '31400' },
    })
    expect(balanceLine(loan, [month('1', '1')])).toEqual({ kind: 'loan', rate: '9.2', payment: '31400', dueDay: 28 })
  })
})
