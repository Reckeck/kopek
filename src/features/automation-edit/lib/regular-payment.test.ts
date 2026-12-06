import { describe, expect, it } from 'vitest'

import {
  mandatoryApplies,
  regularFieldsOf,
  regularInputOf,
  reminderInputOf,
  scheduleOfWhen,
  whenOf,
} from './regular-payment'

const template = { type: 'payment' } as unknown as TransactionInput
const kept = { name: ' Интернет ', active: true, preset: null, time: null }

describe('regular payment fields', () => {
  it('reads a schedule into one «Когда» value and back', () => {
    for (const schedule of [
      { monthly: { day: 22 } },
      { weekly: { weekday: 4 } },
      { every_n_days: { days: 14 } },
      { quarterly: { day: 15, month: 2 } },
    ] as Schedule[])
      expect(scheduleOfWhen(whenOf(schedule))).toEqual(schedule)
    expect(scheduleOfWhen('m40')).toBeNull()
    expect(scheduleOfWhen('x')).toBeNull()
    expect(scheduleOfWhen('q4-10')).toBeNull()
  })

  it("starts a new one as an expense that asks first, on today's day", () => {
    const fields = regularFieldsOf(null, 's1', '2026-11-22')
    expect([fields.when, fields.mode, fields.draft.kind, fields.storeId]).toEqual(['m22', 'asks', 'payment', 's1'])
    expect(regularFieldsOf(null, 's1', '2026-11-30').when).toBe('m28')
  })

  // Q86: a stored bonus opens with its own month of the quarter; a new repeat never picks a quarter by itself.
  it('keeps the month of a stored quarterly bonus when it is edited', () => {
    const bonus = {
      schedule: { quarterly: { day: 5, month: 2 } },
      template: { type: 'topup' },
      for_month_offset: -1,
      workday_shift: 'back',
      asks: false,
      amount_mode: 'varies',
      starts_at: '2026-11-01T00:00:00Z',
    } as unknown as Automation
    expect(regularFieldsOf(bonus, 's1', '2026-11-22').when).toBe('q2-5')
    expect(regularFieldsOf(null, 's1', '2026-11-22').when).toMatch(/^m/)
  })

  it('sends the month only for an income and asks only in that mode', () => {
    const fields = { ...regularFieldsOf(null, 's1', '2026-11-22'), period: '-1' as const, varies: true }
    const expense = regularInputOf(fields, { monthly: { day: 22 } }, template, kept)
    expect(expense.for_month_offset).toBeUndefined()
    expect([expense.name, expense.asks, expense.amount_mode]).toEqual(['Интернет', true, 'varies'])
    const income = regularInputOf(
      { ...fields, mode: 'self', draft: { ...fields.draft, kind: 'topup' } },
      { monthly: { day: 5 } },
      template,
      kept,
    )
    expect([income.for_month_offset, income.asks]).toEqual([-1, false])
  })

  it('sends «Обязательный платёж» for an expense and a transfer to a person, never for an income or an own move', () => {
    const fields = regularFieldsOf(null, 's1', '2026-11-22')
    expect(fields.mandatory).toBe(true)
    expect(regularInputOf(fields, { monthly: { day: 22 } }, template, kept).mandatory).toBe(true)
    expect(regularInputOf({ ...fields, mandatory: false }, { monthly: { day: 22 } }, template, kept).mandatory).toBe(
      false,
    )
    const income = { ...fields, draft: { ...fields.draft, kind: 'topup' as const } }
    expect('mandatory' in regularInputOf(income, { monthly: { day: 5 } }, template, kept)).toBe(false)
    expect(mandatoryApplies({ kind: 'transfer', to: 's2', toContactId: '' })).toBe(false)
    expect(mandatoryApplies({ kind: 'transfer', to: '', toContactId: 'c1' })).toBe(true)
    const stored = {
      schedule: { monthly: { day: 1 } },
      template: { type: 'payment' },
      workday_shift: 'none',
      asks: true,
      amount_mode: 'fixed',
      starts_at: '2026-11-01T00:00:00Z',
      mandatory: false,
    } as unknown as Automation
    expect(regularFieldsOf(stored, 's1', '2026-11-22').mandatory).toBe(false)
  })

  it('turns «Только напомнить» into a repeating reminder that fills the payment', () => {
    const fields = {
      ...regularFieldsOf(null, 's1', '2026-11-22'),
      draft: { ...regularFieldsOf(null, 's1', '2026-11-22').draft, category: 'internet' },
    }
    expect(reminderInputOf(fields, { monthly: { day: 22 } }, 'Интернет', '2026-11-22T06:00:00Z')).toEqual({
      text: 'Интернет',
      due_at: '2026-11-22T06:00:00Z',
      repeat: { every: 1, unit: 'month' },
      pay: { store_id: 's1', category: 'internet' },
    })
    expect(reminderInputOf(fields, { every_n_days: { days: 14 } }, 'x', 'd').repeat).toEqual({ every: 14, unit: 'day' })
  })
})
