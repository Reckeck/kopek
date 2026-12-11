import { describe, expect, it } from 'vitest'

import { shiftDay } from './period'

describe('shiftDay', () => {
  it('moves by calendar days across months and years', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2028-02-28', 1)).toBe('2028-02-29')
    expect(shiftDay('2026-05-10', 0)).toBe('2026-05-10')
  })
})
