import { describe, expect, it } from 'vitest'

import { eventGroup, eventPhase } from './event-phase'

const TODAY = '2026-12-24'
const event = (status: SharedEventStatus, ends_on: string | null, archived = false) => ({
  status,
  starts_on: ends_on,
  ends_on,
  archived,
})

describe('eventPhase', () => {
  it('an event that ended with open debts is unsettled, not running', () => {
    expect(eventPhase(event('in_progress', '2026-11-04'), TODAY)).toBe('unsettled')
    expect(eventPhase(event('settling', '2026-11-04'), TODAY)).toBe('unsettled')
  })

  it('an event still on, on its last day or without dates keeps its status', () => {
    expect(eventPhase(event('in_progress', TODAY), TODAY)).toBe('in_progress')
    expect(eventPhase(event('in_progress', '2027-01-02'), TODAY)).toBe('in_progress')
    expect(eventPhase(event('in_progress', null), TODAY)).toBe('in_progress')
    expect(eventPhase(event('planning', '2026-11-04'), TODAY)).toBe('planning')
    expect(eventPhase(event('closed', '2026-11-04'), TODAY)).toBe('closed')
  })
})

describe('eventGroup', () => {
  it('splits the list into running, waiting for the settling and past', () => {
    expect(eventGroup(event('in_progress', '2027-01-02'), TODAY)).toBe('running')
    expect(eventGroup(event('in_progress', '2026-11-04'), TODAY)).toBe('unsettled')
    expect(eventGroup(event('closed', '2026-11-04'), TODAY)).toBe('past')
    expect(eventGroup(event('in_progress', '2027-01-02', true), TODAY)).toBe('past')
  })
})
