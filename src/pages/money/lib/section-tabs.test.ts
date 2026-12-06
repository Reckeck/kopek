import { describe, expect, it } from 'vitest'

import { BUDGET_TABS, isBudgetTab, stripShown, tabQuery } from './section-tabs'

describe('budget section tabs', () => {
  it('lists the four tabs in the order of the strip', () => {
    expect(BUDGET_TABS.map((tab) => tab.name)).toEqual(['money', 'money-operations', 'money-regular', 'money-reports'])
  })

  it('draws the strip on a tab only', () => {
    expect(isBudgetTab('money-operations')).toBe(true)
    expect(isBudgetTab('money-category')).toBe(false)
    expect(isBudgetTab(undefined)).toBe(false)
  })

  it('keeps only the month between tabs', () => {
    expect(tabQuery({ month: '2026-11', view: 'calendar', cat: 'food' })).toEqual({ month: '2026-11' })
    expect(tabQuery({ view: 'calendar' })).toEqual({})
  })

  it('draws the row only where the sidebar does not list the pages: a phone, a folded sidebar', () => {
    expect(stripShown('money-regular', false, true)).toBe(false)
    expect(stripShown('money-regular', true, true)).toBe(true)
    expect(stripShown('money-regular', false, false)).toBe(true)
    expect(stripShown('money-category', true, false)).toBe(false)
  })
})
