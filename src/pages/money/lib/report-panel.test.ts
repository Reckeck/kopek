import { describe, expect, it } from 'vitest'

import { pickKey, pickScope, pickShown } from './report-panel'

describe('report panel', () => {
  it('a month is exactly its days', () => {
    expect(pickScope({ kind: 'month', month: '2026-02' }, '2025-07', '2026-06')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
  })

  it('a category is its operations over the months the report reads', () => {
    expect(pickScope({ kind: 'category', key: 'groceries' }, '2025-07', '2026-06')).toEqual({
      from: '2025-07-01',
      to: '2026-06-30',
      category: 'groceries',
    })
  })

  it('a selection shows only in its own report', () => {
    const month = { kind: 'month', month: '2026-05' } as const
    const category = { kind: 'category', key: 'taxi' } as const
    expect(pickShown(month, 'flow')).toBe(month)
    expect(pickShown(month, 'categories')).toBeNull()
    expect(pickShown(category, 'categories')).toBe(category)
    expect(pickShown(category, 'inflation')).toBeNull()
    expect(pickShown(null, 'flow')).toBeNull()
  })

  it('keys a selection for the panel’s content', () => {
    expect(pickKey({ kind: 'month', month: '2026-05' })).toBe('month:2026-05')
    expect(pickKey({ kind: 'category', key: 'taxi' })).toBe('category:taxi')
  })
})
