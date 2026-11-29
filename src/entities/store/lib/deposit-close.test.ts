import { describe, expect, it } from 'vitest'

import { addMonths, termInText, termMonthsBetween } from './deposit-close'

describe('deposit close day ↔ term in months (Q95)', () => {
  it('adds months, the 31st falls to the end of a shorter month', () => {
    expect(addMonths('2026-11-29', 12)).toBe('2027-11-29')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15')
  })

  it('a whole number of months back and forth', () => {
    for (const months of [1, 3, 6, 12, 15, 24, 120]) {
      expect(termMonthsBetween('2026-11-29', addMonths('2026-11-29', months))).toBe(months)
    }
    expect(termMonthsBetween('2026-01-31', '2026-02-28')).toBe(1)
  })

  it('a day between two whole months goes to the nearer one, at least one month', () => {
    expect(termMonthsBetween('2026-11-29', '2027-12-05')).toBe(12)
    expect(termMonthsBetween('2026-11-29', '2028-01-20')).toBe(14)
    expect(termMonthsBetween('2026-11-29', '2026-12-01')).toBe(1)
  })

  it('reads the term as «через 1 год 3 мес.»', () => {
    const t = (key: string, params?: Record<string, unknown>) =>
      key === 'depositClose.in'
        ? `через ${params?.term}`
        : key.startsWith('invest.yearsN')
          ? `${params?.n} год`
          : `${params?.n} мес.`
    expect(termInText(15, t, 'ru')).toBe('через 1 год 3 мес.')
    expect(termInText(12, t, 'ru')).toBe('через 1 год')
    expect(termInText(6, t, 'ru')).toBe('через 6 мес.')
  })
})
