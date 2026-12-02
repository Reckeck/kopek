import { describe, expect, it } from 'vitest'

import { calendarYears } from './tax-calendar'

const deadline = (kind: DeadlineKind, date: string, amount: string, paid = '0', part?: number): TaxDeadline => ({
  kind,
  date,
  amount,
  paid,
  ...(part ? { part } : {}),
})

describe('tax calendar (board «Tax calendar»)', () => {
  it('groups by year; paid, not needed, overdue, set aside and short', () => {
    const years = calendarYears(
      [
        deadline('usn_advance', '2026-04-28', '0', '0', 1),
        deadline('usn_advance', '2026-07-28', '500', '0', 2),
        deadline('usn_advance', '2026-10-28', '13410', '13410', 3),
        deadline('contributions_fixed', '2026-12-28', '57390'),
        deadline('usn_year', '2027-04-28', '19200'),
        deadline('contributions_extra', '2027-07-01', '12000'),
      ],
      '2027-04-25',
      77090,
      '2026-11-26',
    )
    expect(years.map((year) => year.year)).toEqual(['2026', '2027'])
    expect(years[0].lines.map((line) => line.state)).toEqual(['none', 'overdue', 'paid', 'reserved'])
    expect(years[1].lines.map((line) => [line.kind, line.state])).toEqual([
      ['declaration', 'filing'],
      ['usn_year', 'reserved'],
      ['contributions_extra', 'short'],
    ])
    expect(years[0].lines[3].days).toBe(32)
  })

  it('lists the 3-НДФЛ filing as a filing and the НДФЛ payment as a payment', () => {
    const [year] = calendarYears(
      [deadline('personal_filing', '2027-04-30', '0'), deadline('personal_payment', '2027-07-15', '129870')],
      null,
      0,
      '2026-12-02',
    )
    expect(year.lines.map((line) => [line.kind, line.state])).toEqual([
      ['personal_filing', 'filing'],
      ['personal_payment', 'short'],
    ])
  })
})
