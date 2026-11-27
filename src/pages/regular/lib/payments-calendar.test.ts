import { describe, expect, it } from 'vitest'

import {
  chosenDay,
  itemsAfter,
  itemsOn,
  markedDays,
  monthDays,
  paymentCells,
  paymentTarget,
  shownMonth,
} from './payments-calendar'

const item = (date: string, amount: string | null, kind: UpcomingKind = 'automation', at = '09:00'): UpcomingItem => ({
  kind,
  source_id: `${kind}-${date}`,
  at: `${date}T${at}:00Z`,
  date,
  title: date,
  store_id: kind === 'loan_payment' ? 's1' : null,
  amount,
  asset: null,
  shortfall: null,
  estimated: false,
})

describe('payments calendar', () => {
  it('takes the day from the address only when it is a real day of the month', () => {
    expect(chosenDay('2026-11-20', '2026-11')).toBe('2026-11-20')
    expect(chosenDay(['2026-11-05'], '2026-11')).toBe('2026-11-05')
    expect(chosenDay('2026-12-01', '2026-11')).toBeNull()
    expect(chosenDay('2026-11-31', '2026-11')).toBeNull()
    expect(chosenDay('soon', '2026-11')).toBeNull()
    expect(chosenDay(undefined, '2026-11')).toBeNull()
  })

  it('steps from the running month up to a year ahead', () => {
    expect(shownMonth('2027-03', '2026-11')).toBe('2027-03')
    expect(shownMonth('2026-10', '2026-11')).toBe('2026-11')
    expect(shownMonth('2027-12', '2026-11')).toBe('2026-11')
    expect(shownMonth('soon', '2026-11')).toBe('2026-11')
    expect(monthDays('2026-02').at(-1)).toBe('2026-02-28')
  })

  it('gives a day its planned sum, or a dot without one', () => {
    const cells = paymentCells([
      item('2026-11-05', null, 'reminder'),
      item('2026-11-20', '30000'),
      item('2026-11-22', '-900'),
    ])
    expect(cells['2026-11-20']).toEqual({ value: 30000, income: true })
    expect(cells['2026-11-22']).toEqual({ value: -900, income: false })
    expect(cells['2026-11-05']).toEqual({ marked: true })
  })

  it('splits the items into the chosen day and the ones after it', () => {
    const items = [
      item('2026-11-25', '-15000'),
      item('2026-11-20', null, 'reminder', '12:00'),
      item('2026-11-20', '30000'),
      item('2026-11-22', '-900'),
    ]
    expect(itemsOn(items, '2026-11-20').map((entry) => entry.kind)).toEqual(['automation', 'reminder'])
    expect(itemsAfter(items, '2026-11-20').map((entry) => entry.date)).toEqual(['2026-11-22', '2026-11-25'])
  })

  it('marks the days that have items but no sum', () => {
    const items = [item('2026-11-05', null, 'reminder'), item('2026-11-20', '30000')]
    expect([...markedDays(items, new Map([['2026-11-20', 30000]]))]).toEqual(['2026-11-05'])
  })

  it('leads each kind of row where the way note says', () => {
    expect(paymentTarget(item('2026-11-20', '1'))).toEqual({
      route: { name: 'automations', query: { card: 'automation-2026-11-20' } },
    })
    expect(paymentTarget(item('2026-11-20', '1', 'housing'))).toEqual({ route: { name: 'money-utilities' } })
    expect(paymentTarget(item('2026-11-20', '1', 'loan_payment'))).toEqual({ entity: { kind: 'store', id: 's1' } })
    expect(paymentTarget(item('2026-11-20', '1', 'debt'))).toBeNull()
    expect(paymentTarget(item('2026-11-20', null, 'reminder'))).toEqual({ route: { name: 'automations-reminders' } })
    expect(paymentTarget(item('2026-11-20', null, 'rejected_run'))).toBeNull()
  })
})
