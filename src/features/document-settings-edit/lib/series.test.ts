import { describe, expect, it } from 'vitest'

import { formatNumber, maskError, seriesOf, shippedSeries, withSeries } from './series'

const settings = (series: DocumentSeries[] = []): DocumentSettings => ({
  series,
  signing: {
    stamp: false,
    signer: { full_name: '', title: '', basis: '', short_name: '' },
    second_signer_on: false,
    second_signer: { full_name: '', title: '', basis: '', short_name: '' },
  },
})

describe('series', () => {
  it('formats a mask with the year and a padded sequence', () => {
    expect(formatNumber('INV-{YYYY}-{NNNN}', 2026, 15)).toBe('INV-2026-0015')
    expect(formatNumber('{YYYY}-{NNN}', 2026, 16)).toBe('2026-016')
  })

  it('reads the shipped series until the user saves one, and drops one equal to it', () => {
    expect(seriesOf(settings(), 'eu').invoice_mask).toBe('INV-{YYYY}-{NNNN}')
    const own = { ...shippedSeries('ru'), invoice_mask: 'СЧ-{NNN}' }
    const saved = withSeries(settings(), own)
    expect(seriesOf(saved, 'ru')).toEqual(own)
    expect(withSeries(saved, shippedSeries('ru')).series).toEqual([])
  })

  it('wants the sequence in a mask', () => {
    expect(maskError('{YYYY}')).toBe('documentSettings.maskNeedsN')
    expect(maskError('{YYYY}-{NN}')).toBeNull()
  })
})
