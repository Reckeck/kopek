import { describe, expect, it } from 'vitest'

import { monthPeriod, yearPeriod } from './period-form'
import { emptyShares, sharesFitPeriod, spreadProblem, spreadRest } from './period-spread'

const quarter: OpPeriod = { kind: 'quarter', start: '2026-10-01', end: '2026-12-31' }
const shares = (...amounts: string[]): MonthShare[] =>
  ['2026-10', '2026-11', '2026-12'].map((month, index) => ({ month, amount: amounts[index] ?? '' }))

describe('the sum check of a spread (B6)', () => {
  it('says what the shares leave of the amount, exactly', () => {
    expect(spreadRest('100', shares('33.33', '33.33', '33.34'))).toBe('0')
    expect(spreadRest('100', shares('10', '20', '60'))).toBe('10')
    expect(spreadRest('100', shares('10', '', '60'))).toBeNull()
  })

  it('a manual spread that does not add up is refused; one that does passes', () => {
    expect(spreadProblem('100', quarter, { mode: 'manual', shares: shares('10', '20', '60') })).toBe('spreadSum')
    expect(spreadProblem('100', quarter, { mode: 'manual', shares: shares('33.33', '33.33', '33.34') })).toBeNull()
    expect(spreadProblem('100', quarter, { mode: 'manual', shares: shares('-1', '50', '51') })).toBe('shareAmount')
  })

  it('shares of other months are refused; a one-month period or no spread says nothing', () => {
    expect(spreadProblem('100', yearPeriod('2026-01-01'), { mode: 'even', shares: shares('1', '2', '97') })).toBe(
      'spreadMonths',
    )
    expect(spreadProblem('100', monthPeriod('2026-10-01'), { mode: 'even', shares: [] })).toBeNull()
    expect(spreadProblem('100', quarter, null)).toBeNull()
  })

  it('empty manual rows name every month of the period', () => {
    expect(emptyShares(quarter)).toEqual(shares())
    expect(sharesFitPeriod(quarter, shares('1', '2', '3'))).toBe(true)
  })
})
