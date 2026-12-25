/**
 * The day chart of «Скоро»: for each of the next days what comes and what leaves, in the base currency. Built from the
 * feed days, so a bar always has a row of the feed to scroll to.
 */
import { UPCOMING_SPAN_DAYS, type FeedDay, flowsOf, totalsOf, type Flow } from './upcoming-feed'

/** One slot of the chart: `income` and `spend` are positive; a day with nothing is `0 / 0`. */
export interface DayBar {
  date: string
  income: number
  spend: number
}

/** The day `offset` days after `iso` (`YYYY-MM-DD`). */
export function addDays(iso: string, offset: number): string {
  const moment = new Date(`${iso}T12:00:00Z`)
  moment.setUTCDate(moment.getUTCDate() + offset)
  return moment.toISOString().slice(0, 10)
}

/** `span` slots from `today`, each the day's converted income and spend; a flow without a rate is left out. */
export function dayBars(
  days: readonly FeedDay[],
  today: string,
  convert: (flow: Flow) => number | null,
  span: number = UPCOMING_SPAN_DAYS,
): DayBar[] {
  const byDate = new Map(days.map((day) => [day.date, day]))
  return Array.from({ length: span }, (_, offset) => {
    const date = addDays(today, offset)
    const day = byDate.get(date)
    if (!day) return { date, income: 0, spend: 0 }
    const items = day.entries.flatMap((entry) => (entry.kind === 'item' ? [entry.item] : []))
    const expected = day.entries.flatMap((entry) => (entry.kind === 'expected' ? [entry.view] : []))
    const { coming, leaving } = totalsOf(flowsOf(items, expected), convert)
    return { date, income: coming, spend: leaving }
  })
}

/** Whether any slot has money: with none the chart is not drawn. */
export const hasBars = (bars: readonly DayBar[]) => bars.some((bar) => bar.income > 0 || bar.spend > 0)
