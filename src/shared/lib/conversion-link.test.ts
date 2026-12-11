import { describe, expect, it } from 'vitest'

import {
  conversionDefaultRange,
  conversionLocation,
  formatConversionMonths,
  monthOf,
  parseConversionMonths,
} from './conversion-link'

describe('conversion link', () => {
  it('reads a period of months and refuses the rest', () => {
    expect(parseConversionMonths('2026-11..2026-12')).toEqual({ from: '2026-11', to: '2026-12' })
    expect(parseConversionMonths('2026-12..2026-11')).toBeNull()
    expect(parseConversionMonths('2026-13..2026-14')).toBeNull()
    expect(parseConversionMonths('2026-11')).toBeNull()
    expect(parseConversionMonths(undefined)).toBeNull()
  })

  it('writes what it reads', () => {
    const range = { from: '2026-01', to: '2026-03' }
    expect(parseConversionMonths(formatConversionMonths(range))).toEqual(range)
  })

  it('names the view, the period and the account of a link', () => {
    expect(conversionLocation()).toEqual({ name: 'money-operations', query: { view: 'conversion' } })
    expect(conversionLocation({ months: monthOf('2026-11-05T10:00:00Z'), account: 's1' }).query).toEqual({
      view: 'conversion',
      months: '2026-11..2026-11',
      account: 's1',
    })
  })

  it('opens on this year by default', () => {
    expect(conversionDefaultRange(new Date('2026-12-11T12:00:00Z'))).toEqual({ from: '2026-01', to: '2026-12' })
  })
})
