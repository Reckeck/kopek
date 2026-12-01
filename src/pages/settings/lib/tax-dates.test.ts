import { describe, expect, it } from 'vitest'

import { advanceDates, taxDateIso } from './tax-dates'

describe('tax dates', () => {
  it('places a date in its year or the next', () => {
    expect(taxDateIso({ month: 12, day: 28, next_year: false }, 2026)).toBe('2026-12-28')
    expect(taxDateIso({ month: 7, day: 1, next_year: true }, 2026)).toBe('2027-07-01')
    expect(advanceDates(28, 2026)).toEqual(['2026-04-28', '2026-07-28', '2026-10-28'])
  })
})
