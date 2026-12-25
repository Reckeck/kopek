import { describe, expect, it } from 'vitest'

import { mandatoryBlock, optionalBlock, savingsBlock, taxDueRows } from './month-blocks'

const row = (key: string, patch: Partial<FlowRow> = {}): FlowRow => ({
  key,
  name: key,
  source: 'category',
  planned: null,
  actual: '0',
  native: null,
  day: null,
  status: 'unplanned',
  occurrence: null,
  limit: null,
  months: [],
  usual: null,
  usual_to_date: null,
  forecast: null,
  tx_ids: [],
  ...patch,
})

const group = (kind: FlowGroupKind, planned: string, actual: string, rows: FlowRow[]): FlowGroup => ({
  kind,
  planned,
  actual,
  usual: null,
  usual_to_date: null,
  rows,
})

const flow = (groups: FlowGroup[], patch: Partial<MonthFlow> = {}): MonthFlow =>
  ({
    currency: 'RUB',
    month: '2026-12',
    running: true,
    days_elapsed: 10,
    days_total: 31,
    groups,
    cumulative: [],
    ...patch,
  }) as unknown as MonthFlow

describe('optionalBlock', () => {
  it('takes the limit as baseline, else usual_to_date, and signs the delta', () => {
    const block = optionalBlock(
      flow([
        group('flexible', '0', '350', [
          row('a', { actual: '150', limit: '100', usual_to_date: '999' }),
          row('b', { actual: '100', usual_to_date: '130' }),
          row('c', { actual: '100' }),
        ]),
      ]),
    )
    const byKey = Object.fromEntries([...block.top, ...block.rest].map((entry) => [entry.key, entry]))
    expect(byKey.a).toMatchObject({ baseline: 100, delta: 50, state: 'over', hasLimit: true })
    expect(byKey.b).toMatchObject({ baseline: 130, delta: -30, state: 'under' })
    expect(byKey.c).toMatchObject({ baseline: null, delta: null, state: null })
    expect(block.actual).toBe(350)
  })

  it('treats a usual of 0 as no baseline: no delta, no state, first time; a limit of 0 stays a limit', () => {
    const block = optionalBlock(
      flow([
        group('flexible', '0', '30', [
          row('new', { actual: '10', usual_to_date: '0' }),
          row('zero', { actual: '10', limit: '0', usual_to_date: '0' }),
          row('none', { actual: '10' }),
        ]),
      ]),
    )
    const byKey = Object.fromEntries([...block.top, ...block.rest].map((entry) => [entry.key, entry]))
    expect(byKey.new).toMatchObject({ baseline: null, delta: null, state: null, firstTime: true })
    expect(byKey.zero).toMatchObject({ baseline: 0, delta: 10, state: 'over', hasLimit: true, firstTime: false })
    expect(byKey.none).toMatchObject({ baseline: null, firstTime: false })
  })

  it('shows five and keeps the rest from six categories', () => {
    const rows = Array.from({ length: 6 }, (_, index) => row(`r${index}`, { actual: String(index) }))
    const block = optionalBlock(flow([group('flexible', '0', '15', rows)]))
    expect(block.top).toHaveLength(5)
    expect(block.rest).toHaveLength(1)
    expect(optionalBlock(flow([group('flexible', '0', '0', rows.slice(0, 5))])).rest).toEqual([])
  })
})

describe('mandatoryBlock', () => {
  const rows = [
    row('late', { source: 'automation', day: 20, status: 'ahead', planned: '300' }),
    row('paid', { source: 'automation', day: 3, status: 'done', planned: '100', actual: '100' }),
    row('overdue', { source: 'automation', day: 8, status: 'overdue', planned: '50' }),
    row('nodate', { actual: '40' }),
    row('soon', { source: 'automation', day: 10, status: 'ahead', planned: '70' }),
    row('soon2', { source: 'utility', day: 10, status: 'ahead', planned: '30' }),
  ]

  it('sums paid and ahead, orders rows by day, maps the due days of the rest of the month', () => {
    const block = mandatoryBlock(flow([group('fixed', '700', '140', rows)]), false)
    expect(block.rows.map((entry) => entry.key)).toEqual(['paid', 'overdue', 'soon', 'soon2', 'late', 'nodate'])
    expect(block.paid).toBe(140)
    expect(block.ahead).toBe(450)
    expect(block.aheadCount).toBe(3)
    expect(block.overdueCount).toBe(1)
    expect(block.dueDays).toEqual({ 10: 100, 20: 300 })
    expect(block.total).toBe(700)
  })

  it('takes the fact when it exceeds the plan, and the fact for a closed month', () => {
    expect(mandatoryBlock(flow([group('fixed', '100', '140', [])]), false).total).toBe(140)
    expect(mandatoryBlock(flow([group('fixed', '700', '140', [])]), true).total).toBe(140)
  })

  it('counts every day of a month that is not running', () => {
    const block = mandatoryBlock(flow([group('fixed', '0', '0', rows)], { running: false }), false)
    expect(block.dueDays).toEqual({ 8: 50, 10: 100, 20: 300 })
  })
})

describe('taxDueRows', () => {
  const deadline = (date: string, amount: string, paid: string, part?: number): TaxDeadline =>
    ({ kind: 'usn_advance', date, amount, paid, part }) as TaxDeadline

  it('keeps unpaid deadlines of the month with amount - paid', () => {
    const rows = taxDueRows(
      [
        deadline('2026-12-28', '1000', '400', 4),
        deadline('2026-12-15', '500', '500'),
        deadline('2026-11-28', '900', '0'),
        deadline('2027-01-28', '900', '0'),
      ],
      '2026-12',
    )
    expect(rows).toEqual([{ kind: 'usn_advance', date: '2026-12-28', part: 4, due: 600 }])
  })
})

describe('savingsBlock', () => {
  it('gives the ring and the goal and pot rows only', () => {
    const block = savingsBlock(
      flow([
        group('put_aside', '1000', '250', [
          row('g', { source: 'goal', planned: '800', actual: '200' }),
          row('p', { source: 'pot', actual: '50' }),
          row('x', { source: 'operation', actual: '10' }),
        ]),
      ]),
    )
    expect(block?.ring).toBe(0.25)
    expect(block?.goals.map((entry) => entry.key)).toEqual(['g', 'p'])
    expect(block?.goals[1].planned).toBeNull()
  })

  it('has no ring without a plan, and hides without goals and plan', () => {
    const goalOnly = savingsBlock(flow([group('put_aside', '0', '50', [row('g', { source: 'goal', actual: '50' })])]))
    expect(goalOnly?.ring).toBeNull()
    expect(savingsBlock(flow([group('put_aside', '0', '0', [])]))).toBeNull()
    expect(savingsBlock(flow([]))).toBeNull()
  })
})
