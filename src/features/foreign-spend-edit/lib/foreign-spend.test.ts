import { describe, expect, it } from 'vitest'

import { foreignSpendErrors, foreignSpendFormOf, foreignSpendOfForm } from './foreign-spend'

describe('foreign spend form', () => {
  it('round-trips a stored setting', () => {
    const setting = { currency: 'thb', fee_percent: '2' }
    expect(foreignSpendOfForm(foreignSpendFormOf(setting))).toEqual(setting)
  })

  it('stores nothing when both fields are blank, and either one alone', () => {
    expect(foreignSpendOfForm({ currency: '', feePercent: ' ' })).toBeNull()
    expect(foreignSpendOfForm({ currency: 'THB', feePercent: '' })).toEqual({ currency: 'thb' })
    expect(foreignSpendOfForm({ currency: '', feePercent: '1,5' })).toEqual({ fee_percent: '1.5' })
  })

  it('wants a fee from 0 to 100', () => {
    expect(foreignSpendErrors({ currency: '', feePercent: '' }).feePercent).toBeNull()
    expect(foreignSpendErrors({ currency: '', feePercent: '2.1' }).feePercent).toBeNull()
    expect(foreignSpendErrors({ currency: '', feePercent: '101' }).feePercent).toBeTruthy()
    expect(foreignSpendErrors({ currency: '', feePercent: '-1' }).feePercent).toBeTruthy()
    expect(foreignSpendErrors({ currency: '', feePercent: 'x' }).feePercent).toBeTruthy()
  })
})
