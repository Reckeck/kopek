import { describe, expect, it } from 'vitest'

import { billDue, isOverdue, lineDueDate, rentDueDate } from './bill-due'

const line = (kind: UtilityKind, paid = '0'): UtilityBillLine =>
  ({ item: { id: JSON.stringify(kind), kind, currency: 'rub' }, amount: '100', paid }) as unknown as UtilityBillLine
const rent = (dueDay: number) =>
  line({ housing: { amount: '45000', due_day: dueDay, deposit: null, automation_id: null } } as unknown as UtilityKind)
const internet = (paid = '0') => line({ static: { amount: '700' } }, paid)
const bill = (lines: UtilityBillLine[], payDay: number | null = 10) => ({
  period: '2026-11',
  pay_day: payDay,
  due_at: `2026-11-${String(payDay ?? 30).padStart(2, '0')}T12:00:00Z`,
  lines,
})

describe('rentDueDate', () => {
  it('is the due day of the month itself, kept inside a short month', () => {
    expect(rentDueDate('2026-12', 5)).toBe('2026-12-05')
    expect(rentDueDate('2026-02', 31)).toBe('2026-02-28')
  })
})

describe('lineDueDate', () => {
  it('the rent by its own day, the other lines by the bill due day of the same month', () => {
    const november = bill([rent(5), internet()])
    expect(lineDueDate(november.lines[0], november)).toBe('2026-11-05')
    expect(lineDueDate(november.lines[1], november)).toBe('2026-11-10')
  })
  it('names no day for a utility of a home without a pay day', () => {
    const november = bill([internet()], null)
    expect(lineDueDate(november.lines[0], november)).toBeNull()
  })
})

describe('billDue', () => {
  it('is the earliest day of an unpaid line, overdue once it has passed', () => {
    expect(billDue(bill([rent(5), internet()]), '2026-12-19')).toEqual({ date: '2026-11-05', overdue: true })
    expect(billDue(bill([rent(5), internet()]), '2026-11-05')).toEqual({ date: '2026-11-05', overdue: false })
  })
  it('skips paid lines and is never overdue when all is paid', () => {
    expect(billDue(bill([internet('700')]), '2026-12-19')).toEqual({ date: null, overdue: false })
  })
})

describe('isOverdue', () => {
  it('is overdue only after the day', () => {
    expect(isOverdue('2026-12-10', '2026-12-10')).toBe(false)
    expect(isOverdue('2026-12-10', '2026-12-11')).toBe(true)
    expect(isOverdue(null, '2026-12-11')).toBe(false)
  })
})
