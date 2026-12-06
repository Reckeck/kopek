import { describe, expect, it } from 'vitest'

import { basisMark, basisMarks } from './basis-marks'

const op = (id: string, moneyMonth: string, months: string[]): MovedOperation => ({
  tx_id: id,
  money_month: moneyMonth,
  months,
  here: '0',
  other: '0',
})

describe('basis marks', () => {
  it('names the month the money moved in when it is not the shown one', () => {
    expect(basisMark(op('bonus', '2026-11', ['2026-12']), '2026-12', 'period')).toEqual({
      kind: 'from',
      month: '2026-11',
      until: null,
    })
  })

  it('names the month an operation paid here is for', () => {
    expect(basisMark(op('net', '2026-12', ['2027-01']), '2026-12', 'money_date')).toEqual({
      kind: 'for',
      month: '2027-01',
      until: null,
    })
  })

  it('reads a spread as the month share by period and as its whole span by money date', () => {
    const spread = op('policy', '2026-12', ['2026-12', '2027-01', '2027-02'])
    expect(basisMark(spread, '2026-12', 'period')).toEqual({ kind: 'part', month: '2026-12', until: null })
    expect(basisMark(spread, '2026-12', 'money_date')).toEqual({ kind: 'for', month: '2026-12', until: '2027-02' })
  })

  it('keeps the marks by operation id', () => {
    const marks = basisMarks(
      [op('bonus', '2026-11', ['2026-12']), op('own', '2026-12', ['2026-12'])],
      '2026-12',
      'period',
    )
    expect(Object.keys(marks)).toEqual(['bonus'])
  })
})
