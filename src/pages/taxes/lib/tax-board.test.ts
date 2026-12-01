import { describe, expect, it } from 'vitest'

import { barParts, daysUntil, deadlineLines, lastDeadline } from './tax-board'

const deadline = (kind: DeadlineKind, date: string, amount: string, paid = '0'): TaxDeadline => ({
  kind,
  date,
  amount,
  paid,
})

describe('tax board lines', () => {
  it('covers the earliest deadlines while the reserve lasts (board «Tax board»)', () => {
    const lines = deadlineLines(
      [
        deadline('contributions_extra', '2027-07-01', '12000'),
        deadline('usn_year', '2027-04-28', '19200'),
        deadline('contributions_fixed', '2026-12-28', '57390'),
        deadline('usn_advance', '2026-10-28', '13410', '13410'),
      ],
      76590,
      '2026-11-26',
    )
    expect(lines.map((line) => [line.deadline.kind, line.reserved])).toEqual([
      ['contributions_fixed', true],
      ['usn_year', true],
      ['contributions_extra', false],
    ])
    expect(lines[0].days).toBe(32)
    expect(daysUntil('2026-11-27', '2026-11-26')).toBe(1)
    expect(lastDeadline(lines.map((line) => line.deadline))).toBe('2027-07-01')
  })

  it('splits the bar into paid, set aside and short', () => {
    const reserve = {
      enabled: true,
      accrued: '90000',
      topped_up: '0',
      paid: '13410',
      set_aside: '76590',
      need: '88590',
      short: '12000',
    }
    const parts = barParts(reserve, 102000)
    expect(Math.round(parts.paid + parts.aside + parts.short)).toBe(100)
  })
})
