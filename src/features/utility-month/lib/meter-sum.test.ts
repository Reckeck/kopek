import { describe, expect, it } from 'vitest'

import { fromSumIssueText } from '@/shared/lib/from-sum-issue'
import { mismatchParts, summaryOfMonth, summaryOfOpen } from './meter-sum'
import type { MeterField } from './meter-fields'

const t = (key: string) => key
const field = { previous: '1100' } as MeterField

describe('summaryOfOpen', () => {
  it('is the typed reading when one is typed', () => {
    expect(summaryOfOpen(field, '1120', 20, undefined)).toEqual({
      previous: '1100',
      reading: '1120',
      consumption: '20',
      source: 'typed',
    })
  })

  it('is the reading the typed amount would give when none is typed', () => {
    const preview = { previous: '1100', consumption: '13.33', reading: '1113.33', issue: null }
    expect(summaryOfOpen(field, '', null, preview)).toMatchObject({ reading: '1113.33', source: 'from_sum' })
  })

  it('keeps only the previous reading when there is nothing to show', () => {
    expect(summaryOfOpen(field, '', null, undefined)).toEqual({
      previous: '1100',
      reading: null,
      consumption: null,
      source: null,
    })
  })
})

describe('summaryOfMonth', () => {
  it('reads a month without a reading as unknown and a stored one as typed unless marked', () => {
    expect(summaryOfMonth(undefined).source).toBeNull()
    const meter = { previous: '1', reading: '2', consumption: '1', source: undefined } as UtilityMonthMeter
    expect(summaryOfMonth(meter).source).toBe('typed')
    expect(summaryOfMonth({ ...meter, source: 'from_sum' }).source).toBe('from_sum')
  })
})

describe('fromSumIssueText', () => {
  it('words a kind by its key and a formula issue by the locale', () => {
    expect(fromSumIssueText({ kind: 'zones' }, t, 'ru')).toBe('utilityMonth.fromSum.issue.zones')
    const issue = { kind: 'formula', issue: { position: 1, text_ru: 'ошибка', text_en: 'error' } } as const
    expect(fromSumIssueText(issue, t, 'ru')).toBe('ошибка')
    expect(fromSumIssueText(issue, t, 'en')).toBe('error')
  })
})

describe('mismatchParts', () => {
  it('words the paid sum, the formula sum and the difference', () => {
    const parts = mismatchParts(
      { paid: '1250', formula: '1206.5', diff: '43.5', pct: '3.6', currency: 'thb' },
      (_key, values) => Object.values(values ?? {}).join('|'),
    )
    expect(parts.filter((part) => 'amount' in part).map((part) => ('amount' in part ? part.amount : ''))).toEqual([
      '1250',
      '1206.5',
      '43.5',
    ])
  })
})
