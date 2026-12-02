import { describe, expect, it } from 'vitest'

import { HOME_BLOCKS } from './home-layout'
import { blockShown, todoShown, upcomingShown } from './home-level'

const SIMPLE = { advanced: false, business: false, property: false }
const ALL = { advanced: true, business: true, property: true }

describe('home by level and module', () => {
  it('draws every block when everything is on', () => {
    expect(HOME_BLOCKS.filter((block) => blockShown(block, ALL))).toEqual([...HOME_BLOCKS])
  })

  it('leaves the forecast and the taxes out at the simple level with the modules off', () => {
    expect(HOME_BLOCKS.filter((block) => !blockShown(block, SIMPLE))).toEqual(['taxes', 'forecast'])
  })

  it('follows each area on its own: taxes need the business module, the forecast the advanced level', () => {
    expect(blockShown('taxes', { ...SIMPLE, business: true })).toBe(true)
    expect(blockShown('forecast', { ...SIMPLE, business: true })).toBe(false)
    expect(blockShown('forecast', { ...SIMPLE, advanced: true })).toBe(true)
    expect(blockShown('taxes', { ...SIMPLE, advanced: true })).toBe(false)
  })

  it('keeps regular payments and reminders among the upcoming rows of the simple level', () => {
    expect(upcomingShown('automation', SIMPLE)).toBe(true)
    expect(upcomingShown('reminder', SIMPLE)).toBe(true)
    expect(upcomingShown('loan_payment', SIMPLE)).toBe(true)
    expect(upcomingShown('debt', SIMPLE)).toBe(true)
  })

  it('hides utilities without the property module and runs without the advanced level', () => {
    expect(upcomingShown('housing', SIMPLE)).toBe(false)
    expect(upcomingShown('housing', { ...SIMPLE, property: true })).toBe(true)
    expect(upcomingShown('rejected_run', SIMPLE)).toBe(false)
    expect(upcomingShown('unconfirmed_run', { ...SIMPLE, advanced: true })).toBe(true)
  })

  it('hides an overdue utility to-do without the property module', () => {
    expect(todoShown('utility_overdue', SIMPLE)).toBe(false)
    expect(todoShown('utility_overdue', { ...SIMPLE, property: true })).toBe(true)
    expect(todoShown('reminder', SIMPLE)).toBe(true)
  })
})
