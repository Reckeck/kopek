import { describe, expect, it } from 'vitest'

import { emptyLoanTerms } from '@/features/loan-edit/@x/account-create'

import { type NewLoanDraft, newLoanInput, owesNow } from './new-loan'

const draft = (patch: Partial<NewLoanDraft> = {}): NewLoanDraft => ({
  name: '',
  amount: '',
  currency: 'rub',
  at: '2026-12-07',
  terms: emptyLoanTerms(),
  ...patch,
})

describe('new loan', () => {
  it('a mortgage goes with its debt as a positive opening, its terms, pledge and currency', () => {
    const input = newLoanInput(
      draft({
        name: ' Ипотека на квартиру ',
        amount: '3000000',
        terms: { ...emptyLoanTerms(), rate: '12', payment: '45000', dueDay: 10, securedBy: 'flat' },
      }),
      'Ипотека',
      '2026-12-07',
    )
    expect(input).toMatchObject({
      name: 'Ипотека на квартиру',
      kind: 'liability',
      currency: 'RUB',
      secured_by: 'flat',
      contact_id: null,
      liability: { kind: 'mortgage', rate: '12', limit: null, due_day: 10, monthly_payment: '45000' },
    })
    expect(input.opening).toMatchObject({ amount: '3000000', asset: { symbol: 'RUB' } })
    expect(input.opening?.at).toBeUndefined()
  })

  it('an empty name takes the kind`s, and no debt means no opening', () => {
    const input = newLoanInput(draft({ amount: '0' }), 'Ипотека', '2026-12-07')
    expect(input.name).toBe('Ипотека')
    expect(input.opening).toBeNull()
    expect(owesNow(draft())).toBe(false)
  })

  it('a debt as of a past day is booked on that day', () => {
    const input = newLoanInput(draft({ amount: '100,5', at: '2026-11-01' }), 'Кредит', '2026-12-07')
    expect(input.opening?.amount).toBe('100.5')
    expect(input.opening?.at?.slice(0, 10)).toBe(new Date('2026-11-01T12:00:00').toISOString().slice(0, 10))
  })
})
