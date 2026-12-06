import { describe, expect, it } from 'vitest'

import { reportKinds, reportTab } from './reports-view'

describe('reportTab', () => {
  it('knows the three reports and falls back to the flow', () => {
    expect(reportTab('categories')).toBe('categories')
    expect(reportTab(['inflation'])).toBe('inflation')
    expect(reportTab(undefined)).toBe('flow')
    expect(reportTab('year')).toBe('flow')
    expect(reportTab('compare')).toBe('flow')
  })

  it('offers inflation at the advanced level only', () => {
    expect(reportKinds(false)).toEqual(['flow', 'categories'])
    expect(reportKinds(true)).toEqual(['flow', 'categories', 'inflation'])
    expect(reportTab('inflation', false)).toBe('flow')
  })
})
