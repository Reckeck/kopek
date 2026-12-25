import type { Ref } from 'vue'

import { lastDay } from '@/shared/lib/drill'
import type { ReportBasis } from '@/shared/store/report-basis'

/** What a report has selected: a month of «Поток» or a category of «Категории». */
export type ReportPick = { kind: 'month'; month: string } | { kind: 'category'; key: string }

/**
 * What the report panel reads from its page: the selection, the way to clear it, and the months (`first` … `month`,
 * `YYYY-MM`) a category's operations are listed over.
 */
export interface ReportPickHost {
  selection: Readonly<Ref<ReportPick | null>>
  unpick: () => void
  first: Readonly<Ref<string>>
  month: Readonly<Ref<string>>
}

/** The part of the journal a selection is made of: its feed is locked to exactly this. */
export interface ReportPickScope {
  from?: string
  to?: string
  period?: PeriodFilter
  category?: string
}

/**
 * A month is its own days; a category is its operations over the months the report reads (`first` … `last`,
 * `YYYY-MM`), so the feed lists what the row's line and sums were counted from. Read «По периоду», the span is the
 * operations' period (an operation moved to another month is listed under that month); read «По дате денег», it is
 * the day the money moved.
 */
export function pickScope(pick: ReportPick, first: string, last: string, basis: ReportBasis): ReportPickScope {
  const span =
    pick.kind === 'month'
      ? { from: `${pick.month}-01`, to: lastDay(pick.month) }
      : { from: `${first}-01`, to: lastDay(last) }
  const base: ReportPickScope = basis === 'period' ? { period: span } : span
  return pick.kind === 'month' ? base : { ...base, category: pick.key }
}

/** A selection belongs to its report: a month to «Поток», a category to «Категории». */
export function pickShown(pick: ReportPick | null, tab: string): ReportPick | null {
  if (!pick) return null
  return (pick.kind === 'month' && tab === 'flow') || (pick.kind === 'category' && tab === 'categories') ? pick : null
}

export const pickKey = (pick: ReportPick) => (pick.kind === 'month' ? `month:${pick.month}` : `category:${pick.key}`)
