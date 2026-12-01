/** Shared wording and keys for planning: schedules, rejections, query keys. */

type Translate = (key: string, params?: Record<string, unknown>) => string

/** Query keys a planning write makes stale. */
export const PLANNING_KEYS = [
  ['automations'],
  ['automation-runs'],
  ['budgets'],
  ['budget-status'],
  ['daily-budget'],
  ['month-summary'],
  ['month-pace'],
  ['spending-overview'],
  ['goals'],
  ['goal-progress'],
  ['goal-calendar'],
  ['reminders'],
  ['price-alerts'],
  ['upcoming'],
  ['calendar'],
  // `Mine`: under `workflows`, so a workflow write refreshes it too.
  ['workflows', 'mine'],
]

/** Keys a transaction write makes stale on top of the planning ones. */
export const LEDGER_KEYS = [
  ['transactions'],
  ['store'],
  ['store-history'],
  ['store-pnl'],
  // An account's inflow and outflow by month (its page and statement, board 442759).
  ['store-months'],
  ['summary'],
  ['stores'],
  ['history'],
  ['net-worth'],
  ['report'],
  ['calendar'],
  ['tx-property-links'],
  ['property-summary'],
  // A correction's «ledger» column is the balance at its moment: any change of history moves it.
  ['adjustment-draft'],
]

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const

/** `Monthly, on the 15th` / `Quarterly on day 15: Jan, Apr, Jul, Oct` / `Every Monday` / `Every 3 days`. */
export function scheduleText(schedule: Schedule, t: Translate): string {
  if ('monthly' in schedule) return t('schedule.monthlyOn', { day: schedule.monthly.day })
  if ('quarterly' in schedule) {
    const { day, month } = schedule.quarterly
    return t('schedule.quarterlyOn', { day, months: t(`schedule.quarterMonths.${month}`) })
  }
  if ('weekly' in schedule) return t('schedule.weeklyOn', { weekday: t(`schedule.weekday.${schedule.weekly.weekday}`) })
  return t('schedule.everyNDays', { days: schedule.every_n_days.days })
}

/**
 * «Когда» of a rule's card: `5-го; в выходной — в пятницу перед ним`, `Раз в квартал, 5-го: янв, апр, июл, окт`. The card
 * and «Задним числом…» (Q86) say a schedule in these same words.
 */
export function ruleWhenText(schedule: Schedule, workday: WorkdayShift, t: Translate): string {
  const base =
    'monthly' in schedule ? t('automationCard.when.monthly', { day: schedule.monthly.day }) : scheduleText(schedule, t)
  return workday === 'none' ? base : `${base}; ${t(`automationCard.when.${workday}`)}`
}

/** Why a run created nothing, in words. `storeName` resolves store ids. */
export function rejectText(reason: RejectReason, t: Translate, storeName: (id: string) => string): string {
  if ('insufficient_funds' in reason) {
    const data = reason.insufficient_funds
    return t('automation.rejected.funds', {
      store: storeName(data.store_id),
      available: data.available,
      required: data.required,
      asset: data.asset.symbol,
    })
  }
  if ('credit_limit_exceeded' in reason) {
    const data = reason.credit_limit_exceeded
    return t('automation.rejected.limit', {
      store: storeName(data.store_id),
      limit: data.limit,
      required: data.required,
    })
  }
  return reason.invalid.message
}

/** `YYYY-MM-DD` of a local `Date`. */
export function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A meter reading's date (`YYYY-MM-DD`) as the month and day it is stored under. */
export function readingDateParts(value: string): { period: string; day: number } | null {
  const match = /^(\d{4}-\d{2})-(\d{2})$/.exec(value)
  return match ? { period: match[1], day: Number(match[2]) } : null
}

/** The `date` input value of a stored reading; a dayless one sits at its month's end. */
export function readingDate(reading: Pick<MeterReading, 'period' | 'day'>): string {
  const [year, month] = reading.period.split('-').map(Number)
  const day = reading.day ?? new Date(year, month, 0).getDate()
  return `${reading.period}-${String(day).padStart(2, '0')}`
}

/** A `date` input value (local midnight) as RFC3339 UTC. */
export function dateInputToIso(value: string): string {
  const parsed = new Date(`${value}T00:00`)
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString()
}

/** RFC3339 as a `date` input value in local time. */
export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? '' : localDate(parsed)
}
