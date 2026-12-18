import { describe, expect, it } from 'vitest'

import { rentDueDate, rentOverdue } from './rent-status'

describe('rentDueDate', () => {
  it('is the due day of the month itself', () => {
    expect(rentDueDate('2026-12', 5)).toBe('2026-12-05')
  })
  it('keeps the 31st inside a short month', () => {
    expect(rentDueDate('2026-02', 31)).toBe('2026-02-28')
  })
})

describe('rentOverdue', () => {
  it('a rent to pay is overdue only after its day', () => {
    expect(rentOverdue('due', '2026-12', 10, '2026-12-10')).toBe(false)
    expect(rentOverdue('due', '2026-12', 10, '2026-12-11')).toBe(true)
  })
  it('a paid rent is never overdue', () => {
    expect(rentOverdue('paid', '2026-11', 10, '2026-12-18')).toBe(false)
  })
})
