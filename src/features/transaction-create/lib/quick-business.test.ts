import { describe, expect, it } from 'vitest'

import { quarterOf, quickBusiness, reserveOf, withBusiness, withIncomeKind } from './quick-business'
import { emptyQuickForm } from './quick-form'

describe('quick add business fields', () => {
  it('overrides the account only when it differs, toggles the income kind', () => {
    const form = emptyQuickForm('payment', 'business')
    expect(quickBusiness(form, true)).toBe(true)
    const personal = withBusiness(form, false, true)
    expect(personal.tax).toEqual({ business: false })
    expect(withBusiness(personal, true, true).tax).toBeNull()
    const income = withIncomeKind(emptyQuickForm('topup'), 'activity')
    expect(income.tax).toEqual({ income_kind: 'activity' })
    expect(withIncomeKind(income, 'activity').tax).toBeNull()
  })

  it('estimates the reserve and the quarter', () => {
    const reserve: TaxReserve = { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' }
    expect(reserveOf('80000', reserve)).toBe(4800)
    expect(reserveOf('80000', { ...reserve, enabled: false })).toBeNull()
    expect(quarterOf('2026-11-12T10:00')).toBe(4)
  })
})
