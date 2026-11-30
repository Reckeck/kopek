import { describe, expect, it } from 'vitest'

import { applyRates, rateDraft, rateFields } from './tax-rates'

const exampleTaxYear = () =>
  ({
    usn_income_rate: '6',
    fixed_contributions: '57390',
    extra_rate: '1',
    extra_threshold: '300000',
    advance_day: 28,
  }) as TaxYear
const reserve: TaxReserve = { enabled: false, percent: '6', extra_percent: '1', extra_threshold: '300000' }

describe('tax rates form', () => {
  it('edits the regime rate, the contributions and the reserve percent', () => {
    const fields = rateFields('usn_income')
    const draft = rateDraft(fields, exampleTaxYear(), reserve)
    expect(draft.usn_income_rate).toBe('6')
    const applied = applyRates(
      fields,
      { ...draft, usn_income_rate: '4', advance_day: '25', reserve_percent: '7' },
      exampleTaxYear(),
      reserve,
      (text) => text,
    )
    expect(applied.values.usn_income_rate).toBe('4')
    expect(applied.values.advance_day).toBe(25)
    expect(applied.reserve.percent).toBe('7')
    expect(rateFields('export_only')).toEqual([])
  })
})
