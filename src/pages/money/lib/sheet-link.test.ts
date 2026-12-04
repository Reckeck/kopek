import { describe, expect, it } from 'vitest'

import { sheetRequest, withoutSheetRequest } from './sheet-link'

describe('sheet link', () => {
  it('opens a named sheet', () => {
    expect(sheetRequest({ sheet: 'plan' })).toEqual({ kind: 'plan', focus: '' })
    expect(sheetRequest({ sheet: 'goals' })).toEqual({ kind: 'goals', focus: '' })
  })
  it('opens the limits on the category of a new-limit request', () => {
    expect(sheetRequest({ new: 'limit', category: 'groceries' })).toEqual({ kind: 'limits', focus: 'groceries' })
    expect(sheetRequest({ new: 'limit' })).toEqual({ kind: 'limits', focus: '' })
  })
  it('ignores anything else', () => {
    expect(sheetRequest({ sheet: 'nope' })).toBeNull()
    expect(sheetRequest({ month: '2026-11' })).toBeNull()
  })
  it('drops the request and keeps the rest of the address', () => {
    expect(withoutSheetRequest({ sheet: 'plan', new: 'limit', category: 'x', month: '2026-11' })).toEqual({
      month: '2026-11',
    })
  })
})
