import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/config/i18n'
import enParts from '@/shared/config/i18n/locales/parts/operation-period.en.json'
import ruParts from '@/shared/config/i18n/locales/parts/operation-period.ru.json'

import { DISTRIBUTION_ERROR_CODES, PERIOD_PROBLEMS, distributionErrorKey } from './period-errors'
import { halfPeriod, monthPeriod, quarterPeriod, yearPeriod } from './period-form'
import { periodBadge, periodLabel, wholeMonthHint } from './period-label'

const t = (key: string, params?: Record<string, unknown>) => i18n.global.t(key, params ?? {})

describe('period labels', () => {
  it('says a month, a half, a quarter, a year and a range the way the chip does', () => {
    expect(periodLabel(monthPeriod('2026-10-01'), t, '2026-11-05')).toBe('за окт')
    expect(periodLabel(halfPeriod('2026-10-01', 'second'), t, '2026-11-05')).toBe('за 16–31 окт')
    expect(periodLabel(halfPeriod('2026-11-01', 'first'), t, '2026-11-05')).toBe('за 1–15 ноя')
    expect(periodLabel(quarterPeriod('2026-11-01'), t, '2026-11-05')).toBe('за 4 кв.')
    expect(periodLabel(yearPeriod('2026-11-01'), t, '2026-11-05')).toBe('за 2026 год')
    expect(periodLabel({ kind: 'range', start: '2026-10-03', end: '2026-12-15' }, t, '2026-11-05')).toBe(
      'за 3 окт – 15 дек',
    )
  })

  it('adds the year when the period lies in another year than the money date', () => {
    expect(periodLabel(monthPeriod('2025-12-01'), t, '2026-01-10')).toBe('за дек 2025')
    expect(periodLabel({ kind: 'range', start: '2026-12-20', end: '2027-01-10' }, t, '2026-12-25')).toBe(
      'за 20 дек 2026 – 10 янв 2027',
    )
  })

  it('a row badge shows only a period other than the month of the money date', () => {
    expect(periodBadge(undefined, '2026-11-05T10:00:00Z', t)).toBeNull()
    expect(periodBadge(monthPeriod('2026-11-01'), '2026-11-05T10:00:00Z', t)).toBeNull()
    expect(periodBadge(monthPeriod('2026-10-01'), '2026-11-05T10:00:00Z', t)).toBe('за окт')
    expect(periodBadge(halfPeriod('2026-11-01', 'first'), '2026-11-05T10:00:00Z', t)).toBe('за 1–15 ноя')
    expect(periodBadge(quarterPeriod('2026-11-01'), '2026-11-20', t)).toBe('за 4 кв.')
    expect(periodBadge(monthPeriod('2025-12-01'), '2026-01-05', t)).toBe('за дек 2025')
  })

  it('the hint of a multi-month period names the month of the money date', () => {
    expect(wholeMonthHint('2026-11-05', t)).toBe('Бюджет посчитает всю сумму в ноябре — в месяце даты денег')
  })
})

describe('error messages', () => {
  it('every stable code has a message key, in both locales', () => {
    for (const code of DISTRIBUTION_ERROR_CODES) {
      const key = distributionErrorKey(code)
      expect(key, code).toMatch(/^distribution\.error\./)
      expect(ruParts).toHaveProperty([key as string])
      expect(enParts).toHaveProperty([key as string])
    }
    for (const problem of [...PERIOD_PROBLEMS, 'kind', 'spread'])
      expect(ruParts).toHaveProperty([`period.error.${problem}`])
    expect(distributionErrorKey('INVALID_INPUT')).toBeNull()
    expect(distributionErrorKey('LINKED_TO_INCOME')).toBe('distribution.error.linkedToIncome')
  })

  it('both locales have the same keys', () => {
    expect(Object.keys(enParts).sort()).toEqual(Object.keys(ruParts).sort())
  })
})
