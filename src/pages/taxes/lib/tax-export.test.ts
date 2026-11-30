import { describe, expect, it } from 'vitest'

import { kudirQuarters, warningCount } from './tax-export'

const row = (date: string, income: string): KudirRow => ({ number: 1, date, comment: '', income })

describe('tax export preview', () => {
  it('sums КУДиР by quarter and the year', () => {
    const totals = kudirQuarters([row('2026-02-01', '100'), row('2026-03-31', '50'), row('2026-11-12', '80')])
    expect(totals.map((total) => total.amount)).toEqual([150, 0, 0, 80, 230])
  })

  it('counts the kinds of warnings', () => {
    const warnings = {
      no_document: 2,
      no_document_amount: '110000',
      unsorted: 0,
      unsorted_amount: '0',
      year_open: true,
    }
    expect(warningCount(warnings)).toBe(2)
  })
})
