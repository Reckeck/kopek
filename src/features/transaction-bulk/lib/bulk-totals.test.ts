import { describe, expect, it } from 'vitest'

import { bulkNet } from './bulk-totals'

describe('bulkNet', () => {
  it('adds the days up and keeps a partial mark', () => {
    expect(
      bulkNet([
        { totalBase: -4660, partial: false },
        { totalBase: -890, partial: false },
      ]),
    ).toEqual({ amount: -5550, partial: false })
    expect(
      bulkNet([
        { totalBase: 100, partial: true },
        { totalBase: -50, partial: false },
      ]),
    ).toEqual({ amount: 50, partial: true })
  })

  it('is zero for nothing picked', () => {
    expect(bulkNet([])).toEqual({ amount: 0, partial: false })
  })
})
