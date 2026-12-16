import { describe, expect, it } from 'vitest'

import { type OpsView, opsViewOf, opsViewQuery, opsViews } from './ops-views'

describe('ops views', () => {
  const all = () => true
  const without =
    (...hidden: OpsView[]) =>
    (view: OpsView) =>
      !hidden.includes(view)

  it('offers a view only while its area shows', () => {
    expect(opsViews(all)).toEqual(['list', 'bank', 'calendar', 'bonuses', 'taxes', 'conversion', 'crypto'])
    expect(opsViews(without('crypto'))).toEqual(['list', 'bank', 'calendar', 'bonuses', 'taxes', 'conversion'])
    expect(opsViews(without('bonuses', 'taxes'))).toEqual(['list', 'bank', 'calendar', 'conversion', 'crypto'])
    expect(opsViews(without('bank', 'bonuses', 'taxes', 'crypto', 'conversion'))).toEqual(['list', 'calendar'])
    expect(opsViews(without('bank', 'bonuses', 'taxes', 'crypto'))).toEqual(['list', 'calendar', 'conversion'])
  })

  it('reads the view, falling back to the list', () => {
    expect(opsViewOf('calendar', all)).toBe('calendar')
    expect(opsViewOf('bonuses', all)).toBe('bonuses')
    expect(opsViewOf('taxes', without('crypto'))).toBe('taxes')
    expect(opsViewOf('crypto', all)).toBe('crypto')
    expect(opsViewOf('conversion', all)).toBe('conversion')
    expect(opsViewOf('conversion', without('conversion'))).toBe('list')
    expect(opsViewOf('crypto', without('crypto'))).toBe('list')
    expect(opsViewOf('taxes', without('taxes'))).toBe('list')
    expect(opsViewOf(undefined, all)).toBe('list')
    expect(opsViewOf('day', all)).toBe('list')
  })

  it('gives the list no query', () => {
    expect(opsViewQuery('list')).toEqual({})
    expect(opsViewQuery('calendar')).toEqual({ view: 'calendar' })
  })
})
