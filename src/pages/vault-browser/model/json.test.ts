import { describe, expect, it } from 'vitest'

import { MASK, childPath, entriesOf, formatBytes, isIsoTime, kindOf, recordPath, relativeTime } from './json'

describe('vault browser json helpers', () => {
  it('builds a JSONPath-like path', () => {
    expect(recordPath('transactions', 12)).toBe('transactions[12]')
    expect(recordPath('settings', null)).toBe('settings')
    expect(childPath('transactions[12]', 'amount')).toBe('transactions[12].amount')
    expect(childPath('sync.stamps', 'stores:abc-1')).toBe('sync.stamps["stores:abc-1"]')
    expect(childPath('stores[0].tags', 2)).toBe('stores[0].tags[2]')
  })

  it('tells the kinds apart, the mask included', () => {
    expect([null, true, 1, 'a', [], {}, MASK].map(kindOf)).toEqual([
      'null',
      'boolean',
      'number',
      'string',
      'array',
      'object',
      'masked',
    ])
    expect(entriesOf({ one: 1 })).toEqual([['one', 1]])
    expect(entriesOf(['x'])).toEqual([[0, 'x']])
    expect(entriesOf('leaf')).toEqual([])
  })

  it('recognises ISO times and words them relative to now', () => {
    expect(isIsoTime('2026-12-25T10:00:00Z')).toBe(true)
    expect(isIsoTime('2026-12-25T10:00:00.123+03:00')).toBe(true)
    expect(isIsoTime('2026-12-25')).toBe(false)
    const now = new Date('2026-12-25T10:00:00Z').getTime()
    expect(relativeTime('2026-12-22T10:00:00Z', 'en', now)).toBe('3 days ago')
    expect(relativeTime('nonsense', 'en', now)).toBe('')
  })

  it('formats sizes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(412)).toBe('412 B')
    expect(formatBytes(48_211)).toBe('47.1 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})
