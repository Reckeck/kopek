import { describe, expect, it } from 'vitest'

import { depositTermsOf, isDepositSubType, rateError, rateOn, takesDepositTerms, withRate } from './deposit-terms'

describe('deposit terms', () => {
  it('belong to the savings, deposit and ПДС sub-accounts of a bank only', () => {
    expect(isDepositSubType('savings')).toBe(true)
    expect(isDepositSubType('card')).toBe(false)
    expect(isDepositSubType('')).toBe(false)
    expect(takesDepositTerms({ kind: 'bank', sub_type: 'pds' })).toBe(true)
    expect(takesDepositTerms({ kind: 'exchange', sub_type: 'savings' })).toBe(false)
  })

  it('reads the empty terms the core assumes', () => {
    expect(depositTermsOf({ deposit: undefined })).toMatchObject({
      rates: [],
      capitalization: 'monthly',
      auto_accrue: false,
    })
  })

  it('adds a rate from its day, replacing one of the same day, oldest first', () => {
    const rates = withRate([{ from: '2026-03-01', rate: '15' }], '2026-01-01', '16,5')
    expect(rates).toEqual([
      { from: '2026-01-01', rate: '16.5' },
      { from: '2026-03-01', rate: '15' },
    ])
    expect(withRate(rates, '2026-03-01', '14')).toEqual([
      { from: '2026-01-01', rate: '16.5' },
      { from: '2026-03-01', rate: '14' },
    ])
    expect(rateOn(rates, '2026-02-10')?.rate).toBe('16.5')
    expect(rateOn(rates, '2025-12-31')).toBeNull()
  })

  it('takes a rate of 0…100 %', () => {
    expect(rateError('16')).toBeNull()
    expect(rateError('0')).toBeNull()
    expect(rateError('')).not.toBeNull()
    expect(rateError('abc')).not.toBeNull()
    expect(rateError('101')).not.toBeNull()
  })
})
