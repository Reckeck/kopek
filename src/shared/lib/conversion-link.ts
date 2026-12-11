import type { LocationQueryRaw } from 'vue-router'

import { type MonthRange, dayKey, presetRange } from '@/shared/lib/period'

/** The period «Конвертация» opens on without a link saying otherwise: this year, as «Налоги». */
export const conversionDefaultRange = (now = new Date()): MonthRange => presetRange('thisYear', now)

const MONTHS = /^(\d{4}-(?:0[1-9]|1[0-2]))\.\.(\d{4}-(?:0[1-9]|1[0-2]))$/

/** `2026-11..2026-12` as a period; `null` for anything else (a missing, malformed or backwards value). */
export function parseConversionMonths(raw: unknown): MonthRange | null {
  const found = typeof raw === 'string' ? MONTHS.exec(raw) : null
  return found && found[1] <= found[2] ? { from: found[1], to: found[2] } : null
}

export const formatConversionMonths = (range: MonthRange): string => `${range.from}..${range.to}`

/**
 * The address of the report «Конвертация» (`?view=conversion`), for the period and the account a link names; the other
 * keys of the address are `months=YYYY-MM..YYYY-MM` and `account=<store id>` (the account's sub-accounts count too).
 */
export function conversionLocation(options: { months?: MonthRange; account?: string } = {}) {
  const query: LocationQueryRaw = { view: 'conversion' }
  if (options.months) query.months = formatConversionMonths(options.months)
  if (options.account) query.account = options.account
  return { name: 'money-operations', query }
}

/** The month of a payment's moment, in the app's zone, as a one-month period (`2026-11-05T…` → `2026-11`). */
export function monthOf(timestamp: string): MonthRange {
  const month = dayKey(new Date(timestamp)).slice(0, 7)
  return { from: month, to: month }
}
