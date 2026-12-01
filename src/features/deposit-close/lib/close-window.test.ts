import { describe, expect, it } from 'vitest'

import { closeWindow, partError } from './close-window'

describe('closeWindow', () => {
  it('opens «не раньше чем через» days from today and ends «до N дней»', () => {
    expect(closeWindow('2026-11-22', true, 60, 10, '2027-03-06')).toEqual({
      earliest: '2026-12-02',
      latest: '2027-01-21',
    })
    expect(closeWindow('2026-11-22', true, 10, 30, null)).toEqual({ earliest: '2026-12-02', latest: '2026-12-02' })
  })

  it('reads «В срок» from the maturity day and three days after it', () => {
    expect(closeWindow('2026-11-22', false, 30, 10, '2027-03-06')).toEqual({
      earliest: '2027-03-06',
      latest: '2027-03-09',
    })
  })
})

describe('partError', () => {
  it('takes a part above zero and below the balance', () => {
    expect(partError('50000', 250000)).toBeNull()
    expect(partError('', 250000)).toBe('depositClose.partPositive')
    expect(partError('0', 250000)).toBe('depositClose.partPositive')
    expect(partError('250000', 250000)).toBe('depositClose.partBelow')
  })
})
