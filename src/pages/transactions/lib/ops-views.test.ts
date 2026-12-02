import { describe, expect, it } from 'vitest'

import { opsViewOf, opsViewQuery, opsViews } from './ops-views'

describe('ops views', () => {
  it('offers the crypto view only with the module on', () => {
    expect(opsViews(false)).toEqual(['list', 'calendar', 'bonuses', 'taxes'])
    expect(opsViews(true)).toEqual(['list', 'calendar', 'bonuses', 'taxes', 'crypto'])
  })

  it('reads the view, falling back to the list', () => {
    expect(opsViewOf('calendar', false)).toBe('calendar')
    expect(opsViewOf('bonuses', true)).toBe('bonuses')
    expect(opsViewOf('taxes', false)).toBe('taxes')
    expect(opsViewOf('crypto', true)).toBe('crypto')
    expect(opsViewOf('crypto', false)).toBe('list')
    expect(opsViewOf(undefined, true)).toBe('list')
    expect(opsViewOf('day', true)).toBe('list')
  })

  it('gives the list no query', () => {
    expect(opsViewQuery('list')).toEqual({})
    expect(opsViewQuery('calendar')).toEqual({ view: 'calendar' })
  })
})
