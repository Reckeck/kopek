/** What one day of a {@link MonthCalendarProps month calendar} shows; every part is optional. */
export interface CalendarCell {
  /** The figure at the cell's bottom, in the page's metric (money, a count); `null` or absent: none. */
  value?: number | null
  /** The figure is planned, not done yet (a day ahead): drawn muted and left out of the totals by default. */
  planned?: boolean
  /** The fill, 0 (none) … 4 (the most): spending against the day's allowance (`heatLevel`). */
  heat?: number
  /** Spent over the day's allowance: a red mark. */
  over?: boolean
  /** Money came in on the day: a green mark. */
  income?: boolean
  /** Something is planned on the day (a payment, a reminder): a dot. */
  marked?: boolean
}

/** A span of days picked by a drag across the grid, both ends included, `YYYY-MM-DD`. */
export interface CalendarSpan {
  from: string
  to: string
}

export interface MonthCalendarProps {
  /** The month picker's heading and the grid's accessible name («Календарь трат»). */
  label: string
  /** By date, `YYYY-MM-DD`; a day without an entry is drawn empty. */
  cells?: Readonly<Record<string, CalendarCell>>
  /** The chosen day: ringed. */
  selected?: string | null
  /** `YYYY-MM-DD`; the local today by default. */
  today?: string
  /** The earliest and the latest month the ‹ › and the month picker reach, `YYYY-MM`. */
  min?: string
  max?: string
  /** A column of week totals on the right (not in the compact look). */
  weekTotals?: boolean
  /** The label of the month's total under the grid; without it there is no total row. */
  totalLabel?: string
  /** Planned figures count in the totals (a calendar of payments, all of whose figures are planned). */
  totalPlanned?: boolean
  /** How a figure reads; the short signed money (`−1,2к`) by default. */
  format?: (value: number) => string
  /** A week's total reads as short signed money in this currency (`−45 тыс. $`), not as the bare figure. */
  weekCurrency?: string
  /** Dots instead of figures, smaller cells; by default on a phone. */
  compact?: boolean
  /** The data is on its way: the cells stay, empty, so the grid keeps its height. */
  loading?: boolean
  /** A drag across the days picks a span (`v-model:span`). */
  spans?: boolean
}
