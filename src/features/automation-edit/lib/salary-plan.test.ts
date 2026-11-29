import { describe, expect, it } from 'vitest'

import { defaultBonus, defaultPayout, missingQuarterMonth, salaryInput } from './salary-plan'

describe('salaryInput', () => {
  // The core keeps only fiat on a card or cash account: a bare ticker (no chain) was refused (owner, 29.11).
  it('books the salary in the fiat currency, not a bare ticker', () => {
    const input = salaryInput({
      ...defaultPayout('salary', 'Зарплата', 'rub'),
      category: 'salary',
      storeId: 'card',
      amount: '90000',
    })
    expect(input.template).toMatchObject({ type: 'topup', asset: { symbol: 'RUB', chain: 'fiat' } })
  })
})

describe('the quarterly bonus (Q65)', () => {
  const draft = { ...defaultBonus('Премия', 'rub'), category: 'salary', storeId: 'card', amount: '50000' }

  it('comes once a quarter, in its month of the quarter, as a salary of its own', () => {
    const input = salaryInput({ ...draft, quarterMonth: 2, day: 20 })
    expect(input.schedule).toEqual({ quarterly: { day: 20, month: 2 } })
    expect(input.preset).toBe('salary')
    expect(input.template).toMatchObject({ type: 'topup', asset: { symbol: 'RUB', chain: 'fiat' } })
  })

  it('starts on the 15th, for the month before, asking the amount', () => {
    const input = salaryInput({ ...draft, quarterMonth: 1 })
    expect(input.schedule).toEqual({ quarterly: { day: 15, month: 1 } })
    expect([input.for_month_offset, input.amount_mode, input.workday_shift]).toEqual([-1, 'varies', 'back'])
  })

  // Q86 (owner, 29.11): a silent «янв, апр, июл, окт» made a bonus paid in фев, май, авг, ноя run in the wrong months.
  it('a new bonus has no month of the quarter until one is picked', () => {
    expect(draft.quarterMonth).toBeNull()
    expect(missingQuarterMonth(draft)).toBe(true)
    expect(() => salaryInput(draft)).toThrow()
  })

  it('a picked month counts, and a monthly payout never asks it', () => {
    expect(missingQuarterMonth({ ...draft, quarterMonth: 2 })).toBe(false)
    expect(missingQuarterMonth(defaultPayout('salary', 'Зарплата', 'rub'))).toBe(false)
  })

  it('a salary or an advance stays monthly', () => {
    expect(salaryInput({ ...draft, quarterMonth: undefined }).schedule).toEqual({ monthly: { day: 15 } })
  })
})

// Q76 (owner, 29.11): «От кого» — the employer — is one for the whole salary: every payout's income names it.
describe('the employer of a salary (Q76)', () => {
  const shared = { category: 'salary', storeId: 'card', contactId: 'romashka' }
  const payouts = [
    defaultPayout('salary', 'Зарплата', 'rub'),
    defaultPayout('advance', 'Аванс', 'rub'),
    { ...defaultBonus('Премия', 'rub'), quarterMonth: 2 as const },
  ]

  it('goes to the template of the salary, the advance and the bonus alike', () => {
    const contacts = payouts.map(
      (payout) => salaryInput({ ...payout, ...shared, amount: '1' }).template.common.contact_id,
    )
    expect(contacts).toEqual(['romashka', 'romashka', 'romashka'])
  })

  it('is optional: without it the income names nobody', () => {
    const input = salaryInput({ ...payouts[0], ...shared, contactId: '', amount: '1' })
    expect(input.template.common.contact_id).toBeNull()
  })
})
