import { describe, expect, it } from 'vitest'

import { companyNameOf, contractStatus, daysUntil } from './contract-status'

describe('contractStatus', () => {
  it('has no tone without a term', () => {
    expect(contractStatus(null, 30, '2026-12-05')).toBeNull()
  })
  it('is ok far from the end', () => {
    expect(contractStatus('2027-08-31', 30, '2026-12-05')).toBe('ok')
  })
  it('warns inside the reminder window, the last day included', () => {
    expect(contractStatus('2027-01-04', 30, '2026-12-05')).toBe('soon')
    expect(contractStatus('2026-12-05', 30, '2026-12-05')).toBe('soon')
  })
  it('is expired the day after the last day', () => {
    expect(contractStatus('2026-12-04', 30, '2026-12-05')).toBe('expired')
  })
  it('counts days across a month', () => {
    expect(daysUntil('2026-12-31', '2026-12-05')).toBe(26)
  })
})

describe('companyNameOf', () => {
  it('names the company after the home', () => {
    expect(companyNameOf('  Квартира на Патонга ')).toBe('Квартира на Патонга')
  })
})
