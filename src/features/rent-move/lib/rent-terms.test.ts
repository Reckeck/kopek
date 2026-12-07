import { describe, expect, it } from 'vitest'

import { carriedContractTo } from './rent-terms'

describe('the new room’s contract end on a move', () => {
  it('carries the old contract’s end', () => {
    expect(carriedContractTo('2027-09-17', '2026-12-07')).toBe('2027-09-17')
  })
  it('leaves it empty when the old contract had none or has ended', () => {
    expect(carriedContractTo(null, '2026-12-07')).toBe('')
    expect(carriedContractTo('2026-11-30', '2026-12-07')).toBe('')
  })
})
