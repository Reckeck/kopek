import { describe, expect, it } from 'vitest'

import { countryName } from './country-name'

describe('countryName', () => {
  it('names a country by its two- or three-letter code', () => {
    expect(countryName('TH', 'en')).toBe('Thailand')
    expect(countryName('THA', 'en')).toBe('Thailand')
    expect(countryName('tha', 'ru')).toBe('Таиланд')
  })

  it('keeps a code nobody knows and says nothing for a blank one', () => {
    expect(countryName('QQQQ', 'en')).toBe('QQQQ')
    expect(countryName('', 'en')).toBe('')
  })
})
