import { describe, expect, it } from 'vitest'

import { nearestDeadline, openDeadlines, paymentTagOf } from './tax-payment'

const deadline = (kind: DeadlineKind, date: string, amount: string, paid = '0', part?: number): TaxDeadline => ({
  kind,
  date,
  amount,
  paid,
  ...(part ? { part } : {}),
})

describe('tax payment', () => {
  it('tags a payment by its deadline (v35-q6)', () => {
    expect(paymentTagOf(deadline('usn_advance', '2026-10-28', '1', '0', 3), 2026)).toEqual({
      kind: 'usn_advance',
      year: 2026,
      part: 3,
    })
    expect(paymentTagOf(deadline('npd_month', '2026-12-28', '1', '0', 11), 2026)).toEqual({
      kind: 'npd',
      year: 2026,
      part: 11,
    })
  })

  it('tags the НДФЛ of the 3-НДФЛ as ndfl', () => {
    expect(paymentTagOf(deadline('personal_payment', '2027-07-15', '1'), 2026)).toEqual({ kind: 'ndfl', year: 2026 })
  })

  it('finds the nearest open deadline; an earlier unpaid one uses the reserve first', () => {
    const list = [
      deadline('contributions_fixed', '2026-12-28', '57390'),
      deadline('usn_advance', '2026-10-28', '13410', '13410', 3),
      deadline('usn_advance', '2026-07-28', '5000', '0', 2),
    ]
    expect(nearestDeadline(list, 60000, '2026-11-26')).toMatchObject({ left: 57390, reserved: false })
    expect(nearestDeadline(list, 70000, '2026-11-26')?.reserved).toBe(true)
    expect(nearestDeadline([], 0, '2026-11-26')).toBeNull()
  })

  it('lists the open deadlines from today', () => {
    const list = [deadline('usn_year', '2027-04-28', '19200'), deadline('usn_advance', '2026-10-28', '1', '1', 3)]
    expect(openDeadlines(list, '2026-11-26').map((line) => line.left)).toEqual([19200])
  })
})
