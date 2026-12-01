import { describe, expect, it } from 'vitest'

import { groupByDay } from './group-by-day'

const record = (key: string, deliveredAt: string): NoticeRecord => ({
  key,
  category: 'reminder',
  title: key,
  body: '',
  link: null,
  at: deliveredAt,
  delivered_at: deliveredAt,
  read: false,
})

describe('groupByDay', () => {
  it('keeps the order and puts the records of one local day together', () => {
    const groups = groupByDay([
      record('a', '2026-11-30T12:00:00'),
      record('b', '2026-11-30T09:00:00'),
      record('c', '2026-11-28T09:00:00'),
    ])
    expect(groups.map(([, records]) => records.map((entry) => entry.key))).toEqual([['a', 'b'], ['c']])
  })

  it('is empty without records', () => {
    expect(groupByDay([])).toEqual([])
  })
})
