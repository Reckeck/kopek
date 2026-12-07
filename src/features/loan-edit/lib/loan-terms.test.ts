import { describe, expect, it } from 'vitest'

import {
  emptyLoanTerms,
  liabilityTerms,
  loanFields,
  loanKindChoices,
  loanTermsErrors,
  loanTermsOf,
  pledgeCandidates,
  pledgeUpFront,
} from './loan-terms'

const node = (store: Partial<Store>, children: StoreTreeNode[] = []) =>
  ({
    store: { id: 'id', kind: 'bank', archived: false, parent_id: null, property: null, ...store },
    children,
  }) as StoreTreeNode

describe('loan terms', () => {
  it('a filled form becomes the terms the core keeps, blanks as nothing', () => {
    const draft = { ...emptyLoanTerms(), rate: '12', payment: '45000,50', dueDay: 10, securedBy: 'flat' }
    expect(liabilityTerms(draft)).toEqual({
      kind: 'mortgage',
      rate: '12',
      limit: null,
      due_day: 10,
      monthly_payment: '45000.50',
    })
    expect(loanFields(draft)).toMatchObject({ secured_by: 'flat', contact_id: null })
    expect(liabilityTerms(emptyLoanTerms('loan'))).toEqual({
      kind: 'loan',
      rate: null,
      limit: null,
      due_day: null,
      monthly_payment: null,
    })
  })

  it('a credit limit set elsewhere survives an edit of the terms', () => {
    expect(liabilityTerms(emptyLoanTerms('credit_card'), '100000').limit).toBe('100000')
  })

  it('reads the terms of a loan back into the form', () => {
    const store = {
      liability: { kind: 'mortgage', rate: '9.2', limit: null, due_day: 28, monthly_payment: '31400' },
      secured_by: 'flat',
      contact_id: 'bank',
    } as Store
    expect(loanTermsOf(store)).toEqual({
      kind: 'mortgage',
      rate: '9.2',
      payment: '31400',
      dueDay: 28,
      securedBy: 'flat',
      contactId: 'bank',
    })
    expect(loanTermsOf({ liability: null, secured_by: null, contact_id: null }).kind).toBe('loan')
  })

  it('refuses a rate or a payment that is not a number or is below zero', () => {
    expect(loanTermsErrors({ ...emptyLoanTerms(), rate: 'abc', payment: '-1' })).toEqual({
      rate: expect.any(String),
      payment: expect.any(String),
    })
    expect(loanTermsErrors(emptyLoanTerms())).toEqual({ rate: null, payment: null })
  })

  it('offers the four kinds, and an old credit card keeps its own', () => {
    expect(loanKindChoices('loan')).toEqual(['mortgage', 'loan', 'installment', 'other'])
    expect(loanKindChoices('credit_card')).toContain('credit_card')
  })

  it('asks the pledge in the open only for a mortgage', () => {
    expect(pledgeUpFront('mortgage')).toBe(true)
    expect(pledgeUpFront('loan')).toBe(false)
  })

  it('pledges only a live owned top-level property', () => {
    const flat = node({ id: 'flat', kind: 'property' }, [node({ id: 'part', kind: 'property', parent_id: 'flat' })])
    const rented = node({
      id: 'rented',
      kind: 'property',
      property: { category: 'flat', rented: true } as PropertyInfo,
    })
    const sold = node({ id: 'sold', kind: 'property', archived: true })
    const picked = pledgeCandidates([flat, rented, sold, node({ id: 'card' })])
    expect(picked.map((entry) => entry.store.id)).toEqual(['flat'])
    expect(picked[0].children).toEqual([])
  })
})
