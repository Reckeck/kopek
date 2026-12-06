import { describe, expect, it } from 'vitest'

import {
  automationOf,
  categoryOf,
  daysKeyOf,
  deviation,
  feedWindow,
  fillPct,
  flowEmpty,
  groupAhead,
  pickOf,
  rowAmount,
  sortedRows,
  splitParts,
  todayPct,
} from './flow-view'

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

const group = (kind: FlowGroupKind, planned: string, actual: string, rows: FlowRow[] = []): FlowGroup => ({
  kind,
  planned,
  actual,
  usual: null,
  usual_to_date: null,
  rows,
})

const flow = (groups: FlowGroup[], patch: Partial<MonthFlow> = {}): MonthFlow => ({
  currency: 'RUB',
  month: '2026-12',
  running: true,
  days_elapsed: 6,
  days_total: 31,
  first_data_month: '2026-06',
  usual_months: 5,
  free: { pool: '120000', spent: '3000', left: '117000', per_day: '4680', pace_delta: '1000', forecast: '15000' },
  groups,
  cumulative: [],
  spent_native: [],
  skipped_no_rate: 0,
  moved: [],
  ...patch,
})

const month = () =>
  flow([
    group('income', '200000', '99000'),
    group('fixed', '60000', '0', [
      row('automation:rent:2026-12-16', { source: 'automation', planned: '45000', status: 'ahead', day: 16 }),
      row('automation:net:2026-12-02', { source: 'automation', planned: '900', status: 'overdue', day: 2 }),
    ]),
    group('put_aside', '20000', '5000'),
    group('flexible', '120000', '3000', [
      row('category:food', { actual: '2000', usual_to_date: '3100', tx_ids: ['a', 'b'] }),
      row('category:taxi', { actual: '1000', usual_to_date: '400', tx_ids: ['c'] }),
    ]),
    group('other', '0', '0'),
  ])

describe('flow view', () => {
  it('cuts the income into its uses and hides an empty «other»', () => {
    const parts = splitParts(month())
    expect(parts.map((part) => part.kind)).toEqual(['fixed', 'put_aside', 'flexible'])
    expect(parts.map((part) => Math.round(part.share))).toEqual([30, 10, 60])
    expect(parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(100)
    expect(parts[1].fill).toBe(25)
  })

  it('keeps a part that went over its plan inside the bar and shows «other» once it has money', () => {
    const over = month()
    over.groups[4] = group('other', '8000', '8000')
    over.groups[1] = { ...over.groups[1], actual: '90000' }
    const parts = splitParts(over)
    expect(parts.map((part) => part.kind)).toEqual(['fixed', 'put_aside', 'flexible', 'other'])
    expect(parts[0].fill).toBe(100)
    expect(parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(100)
  })

  it('counts what is ahead and what is late', () => {
    expect(groupAhead(month().groups[1])).toEqual({ ahead: 1, overdue: 1 })
  })

  it('sorts flexible rows by the excess over the usual, by amount on request or without a baseline', () => {
    const rows = month().groups[3].rows
    expect(sortedRows(rows, 'deviation').map((entry) => entry.key)).toEqual(['category:taxi', 'category:food'])
    expect(sortedRows(rows, 'amount').map((entry) => entry.key)).toEqual(['category:food', 'category:taxi'])
    const bare = rows.map((entry) => ({ ...entry, usual_to_date: null }))
    expect(sortedRows(bare, 'deviation').map((entry) => entry.key)).toEqual(['category:food', 'category:taxi'])
    expect(deviation(rows[0])).toBe(-1100)
    expect(deviation(bare[0])).toBeNull()
  })

  it('shows the planned amount of a row whose money has not moved', () => {
    expect(rowAmount({ status: 'ahead', actual: '0', planned: '45000' })).toBe('45000')
    expect(rowAmount({ status: 'done', actual: '44000', planned: '45000' })).toBe('44000')
  })

  it('fills bars and marks today only in a running month', () => {
    expect(fillPct('50', '200')).toBe(25)
    expect(fillPct('300', '200')).toBe(100)
    expect(fillPct('5', null)).toBe(100)
    expect(fillPct('0', '0')).toBe(0)
    expect(todayPct(month())).toBeCloseTo((6 / 31) * 100)
    expect(todayPct(flow([], { running: false }))).toBeUndefined()
  })

  it('reads row keys', () => {
    expect(automationOf('automation:rent:2026-12-16')).toBe('rent')
    expect(automationOf('category:food')).toBeNull()
    expect(categoryOf('category:food')).toBe('food')
    expect(daysKeyOf('category:food')).toBe('category:food')
    expect(daysKeyOf('flexible')).toBe('flexible')
    expect(daysKeyOf('automation:rent:2026-12-16')).toBeNull()
  })

  it('finds a picked row or a whole group with the operations behind it', () => {
    const data = month()
    expect(pickOf(data, 'category:food')).toMatchObject({ kind: 'flexible', txIds: ['a', 'b'] })
    expect(pickOf(data, 'flexible')).toMatchObject({ kind: 'flexible', row: null, txIds: ['a', 'b', 'c'] })
    expect(pickOf(data, 'category:gone')).toBeNull()
    expect(pickOf(data, null)).toBeNull()
  })

  it('reaches two months back and one ahead for the feed of a period reading', () => {
    expect(feedWindow('2026-12')).toEqual({ from: '2026-10-01', to: '2027-01-31' })
    expect(feedWindow('2026-01')).toEqual({ from: '2025-11-01', to: '2026-02-28' })
  })

  it('knows an empty month', () => {
    expect(flowEmpty(month())).toBe(false)
    expect(flowEmpty(flow(FLOW.map((kind) => group(kind, '0', '0'))))).toBe(true)
  })
})

const FLOW: FlowGroupKind[] = ['income', 'fixed', 'put_aside', 'flexible', 'other']
