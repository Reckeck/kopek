import { formatPct, formatQuantity } from '@/shared/lib/format'
import { type SumPart, composeSums } from '@/shared/lib/money-parts'

import type { MeterField } from './meter-fields'

type T = (key: string, values?: Record<string, unknown>) => string

/** What the block of a month's meter shows: the meter before, after, the used and how the reading came. */
export interface MeterSummary {
  previous: string | null
  reading: string | null
  consumption: string | null
  source: ReadingSource | null
}

export const EMPTY_SUMMARY: MeterSummary = { previous: null, reading: null, consumption: null, source: null }

/** The meter of a paid month as the query gives it. */
export function summaryOfMonth(meter: UtilityMonthMeter | undefined): MeterSummary {
  if (!meter) return EMPTY_SUMMARY
  return {
    previous: meter.previous,
    reading: meter.reading,
    consumption: meter.consumption,
    source: meter.reading === null ? null : (meter.source ?? 'typed'),
  }
}

/** The meter of a month still to pay: the typed reading, else the one the typed amount would give. */
export function summaryOfOpen(
  field: MeterField,
  typed: string,
  used: number | null,
  preview: UtilityFromSumPreview | undefined,
): MeterSummary {
  if (typed.trim() && used !== null)
    return { previous: field.previous, reading: typed.trim(), consumption: String(used), source: 'typed' }
  if (preview?.reading)
    return {
      previous: preview.previous,
      reading: preview.reading,
      consumption: preview.consumption,
      source: 'from_sum',
    }
  return { ...EMPTY_SUMMARY, previous: field.previous }
}

const ISSUE_KEYS: Partial<Record<FromSumIssue['kind'], string>> = {
  not_metered: 'notMetered',
  zones: 'zones',
  no_previous: 'noPrevious',
  not_increasing: 'notIncreasing',
  above_at_zero: 'aboveAtZero',
  unreachable: 'unreachable',
}

/** Why a reading cannot be counted from the sum, worded for the sheet. */
export function fromSumIssueText(issue: FromSumIssue, t: T, locale: string): string {
  if (issue.kind === 'formula') return locale.startsWith('ru') ? issue.issue.text_ru : issue.issue.text_en
  if (issue.kind === 'reading') return issue.issue
  return t(`utilityMonth.fromSum.issue.${ISSUE_KEYS[issue.kind]}`)
}

/** «≈ 13,33 м³ · показание 1 113,33»: what the hint under a row says of a counted reading. */
export function fromSumHintText(preview: UtilityFromSumPreview, unit: string, t: T): string {
  return t('utilityMonth.fromSum.hint', {
    used: formatQuantity(preview.consumption ?? 0, 2),
    unit,
    reading: formatQuantity(preview.reading ?? 0, 2),
  })
}

export interface Mismatch {
  paid: string | number
  formula: string | number
  diff: string | number
  /** `diff` to the formula's amount, in percent. */
  pct: string | number
  currency: string
}

/** What a paid month's meter says of the money not adding up; `null` when it does (or nothing could be checked). */
export function mismatchOf(meter: UtilityMonthMeter | undefined, currency: string): Mismatch | null {
  if (!meter?.mismatch || meter.formula_amount === null) return null
  return {
    paid: meter.paid,
    formula: meter.formula_amount,
    diff: meter.mismatch.amount,
    pct: meter.mismatch.pct,
    currency,
  }
}

/** «Не сходится: оплачено 1 250 ฿, по формуле 1 206,50 ฿ (+43,50 ฿, +3,6 %)» as parts, so each sum is a `<Money>`. */
export function mismatchParts(mismatch: Mismatch, t: T): SumPart[] {
  const { mark, parts } = composeSums()
  const money = (amount: string | number, signed = false) =>
    mark({ amount: String(amount), currency: mismatch.currency, decimals: 2, signed })
  return parts(
    t('utilityMonth.mismatch', {
      paid: money(mismatch.paid),
      formula: money(mismatch.formula),
      diff: money(mismatch.diff, true),
      pct: formatPct(mismatch.pct, { signed: true, decimals: 1 }),
    }),
  )
}
