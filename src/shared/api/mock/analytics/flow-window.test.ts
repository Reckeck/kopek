import { describe, expect, it } from 'vitest'

import { flowInWindow, type MockFlow } from './flows'

const flow = (month: string, date: string, periodic: boolean): MockFlow => ({
  month,
  date,
  group: null,
  key: 'salary',
  carried: ['salary'],
  counted: ['salary'],
  roots: ['salary'],
  value: 100,
  withheld: 0,
  incoming: true,
  periodic,
  txId: 'tx',
  unpriced: null,
})

describe('flowInWindow (planning/flows.rs in_window)', () => {
  it('reads a salary for October paid in November in October by period', () => {
    const salary = flow('2026-10', '2026-11-05', true)
    expect(flowInWindow(salary, '2026-10-01', '2026-10-31')).toBe(true)
    expect(flowInWindow(salary, '2026-11-01', '2026-11-30')).toBe(false)
  })

  it('reads the same salary in November by the money date', () => {
    const salary = flow('2026-11', '2026-11-05', false)
    expect(flowInWindow(salary, '2026-10-01', '2026-10-31')).toBe(false)
    expect(flowInWindow(salary, '2026-11-01', '2026-11-30')).toBe(true)
    expect(flowInWindow(salary, '2026-11-06', '2026-11-30')).toBe(false)
  })
})
