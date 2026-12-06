import { describe, expect, it } from 'vitest'

import { cashbackLinks, cashbackSpan } from './cashback-links'

describe('cashbackSpan', () => {
  it('reads the month and the year the way the report does', () => {
    expect(cashbackSpan('month', '2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(cashbackSpan('year', '2026-02-14')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
})

describe('cashbackLinks', () => {
  it('opens cashback income and the loyalty top-ups of the span', () => {
    const links = cashbackLinks('month', ['loyal-1', 'loyal-2'], '2026-11-30')
    expect(links.cashback).toMatchObject({
      name: 'money-operations',
      query: { from: '2026-11-01', to: '2026-11-30', cat: 'cashback', kind: 'topup' },
    })
    expect(links.points).toMatchObject({
      name: 'money-operations',
      query: { from: '2026-11-01', to: '2026-11-30', store: 'loyal-1,loyal-2', kind: 'topup' },
    })
  })

  it('has no points link without a loyalty wallet', () => {
    expect(cashbackLinks('year', [], '2026-11-30').points).toBeNull()
  })
})
