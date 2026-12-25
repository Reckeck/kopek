import { describe, expect, it } from 'vitest'

import { BILLS_TO, mandatoryTap } from './mandatory-tap'

describe('mandatoryTap', () => {
  it('opens the payment editor of an automation row', () => {
    expect(mandatoryTap({ key: 'automation:rent-1:2026-12-05', source: 'automation' })).toEqual({
      kind: 'payment',
      id: 'rent-1',
    })
  })

  it('sends a utility row to the bills page', () => {
    expect(mandatoryTap({ key: 'utility:water', source: 'utility' })).toEqual({ kind: 'bills' })
  })

  it('opens the detail panel for any other row', () => {
    expect(mandatoryTap({ key: 'loan:card', source: 'loan' })).toEqual({ kind: 'detail' })
    expect(mandatoryTap({ key: 'category:rent', source: 'category' })).toEqual({ kind: 'detail' })
  })

  it('names the bills page in one place', () => {
    expect(BILLS_TO).toEqual({ name: 'money-upcoming', query: { view: 'utilities' } })
  })
})
