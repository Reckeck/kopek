import { describe, expect, it } from 'vitest'

import { whereIncomeTo, whereLineTo } from './where-links'

const query = (to: unknown) => (to as { query: Record<string, string> }).query

describe('whereLineTo', () => {
  it('leads a figure to the month’s operations behind it', () => {
    expect(query(whereLineTo('spending', '2026-11'))).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
      kind: 'payment',
    })
    expect(query(whereLineTo('moved', '2026-11')).kind).toBe('transfer,convert')
    expect(query(whereLineTo('losses', '2026-11')).fee).toBe('1')
    expect(query(whereIncomeTo('2026-11')).kind).toBe('topup')
  })

  it('leads the loans to the people and what stayed to the capital', () => {
    expect(whereLineTo('lent', '2026-11')).toEqual({ name: 'contacts' })
    expect(whereLineTo('left', '2026-11')).toEqual({ name: 'money-wealth' })
  })
})
