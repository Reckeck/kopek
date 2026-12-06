import { lastDay } from '@/shared/lib/drill'

/** What a report has selected: a month of «Поток» or a category of «Категории». */
export type ReportPick = { kind: 'month'; month: string } | { kind: 'category'; key: string }

/** The part of the journal a selection is made of: its feed is locked to exactly this. */
export interface ReportPickScope {
  from: string
  to: string
  category?: string
}

/**
 * A month is its own days; a category is its operations over the months the report reads (`first` … `last`,
 * `YYYY-MM`), so the feed lists what the row's line and sums were counted from.
 */
export function pickScope(pick: ReportPick, first: string, last: string): ReportPickScope {
  if (pick.kind === 'month') return { from: `${pick.month}-01`, to: lastDay(pick.month) }
  return { from: `${first}-01`, to: lastDay(last), category: pick.key }
}

/** A selection belongs to its report: a month to «Поток», a category to «Категории». */
export function pickShown(pick: ReportPick | null, tab: string): ReportPick | null {
  if (!pick) return null
  return (pick.kind === 'month' && tab === 'flow') || (pick.kind === 'category' && tab === 'categories') ? pick : null
}

export const pickKey = (pick: ReportPick) => (pick.kind === 'month' ? `month:${pick.month}` : `category:${pick.key}`)
