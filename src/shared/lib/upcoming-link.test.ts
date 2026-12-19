import { describe, expect, it } from 'vitest'

import { upcomingLink, upcomingLocation } from './upcoming-link'

const item = (kind: UpcomingKind, sourceId = 'x1', storeId: string | null = null) => ({
  kind,
  source_id: sourceId,
  store_id: storeId,
})

describe('upcomingLink', () => {
  it('sends an automation to its card in «Автоматизации»', () => {
    expect(upcomingLink(item('automation', 'a1'))).toEqual({ route: { name: 'automations', query: { edit: 'a1' } } })
  })

  it('opens a reminder, a loan and a debt as cards', () => {
    expect(upcomingLink(item('reminder', 'r1'))).toEqual({ entity: { kind: 'reminder', id: 'r1' } })
    expect(upcomingLink(item('loan_payment', 'l1', 's1'))).toEqual({ entity: { kind: 'store', id: 's1' } })
    expect(upcomingLink(item('debt', 'd1', 's2'))).toEqual({ entity: { kind: 'store', id: 's2' } })
  })

  it('leads utilities and run problems to their screens', () => {
    expect(upcomingLink(item('housing'))).toEqual({ route: { name: 'money-upcoming', query: { view: 'utilities' } } })
    expect(upcomingLink(item('rejected_run'))).toEqual({ route: { name: 'automations-journal' } })
    expect(upcomingLink(item('unconfirmed_run'))).toEqual({ route: { name: 'automations-journal' } })
  })

  it('leads nowhere without a target', () => {
    expect(upcomingLink(item('automation', ''))).toBeNull()
    expect(upcomingLink(item('debt'))).toBeNull()
    expect(upcomingLink(item('loan_payment'))).toBeNull()
  })
})

describe('upcomingLocation', () => {
  it('gives a route as it is and an entity as the card pushed onto the stack', () => {
    expect(upcomingLocation(item('housing'), {})).toEqual({ name: 'money-upcoming', query: { view: 'utilities' } })
    expect(upcomingLocation(item('reminder', 'r1'), { tab: 'x' })).toEqual({ query: { tab: 'x', open: 'reminder:r1' } })
    expect(upcomingLocation(item('loan_payment', 'l1', 's1'), {})).toEqual({ name: 'wallet', params: { id: 's1' } })
    expect(upcomingLocation(item('debt'), {})).toBeNull()
  })
})
