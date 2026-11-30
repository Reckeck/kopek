import { parseError } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { ruleWhenText } from '@/shared/lib/planning'

/** The refusals the core words with a token first (`usecases::workflow::backdate`), and their texts. */
const REFUSALS: Record<string, string> = {
  as_of_future: 'backdate.error.future',
  as_of_before_account: 'backdate.error.beforeAccount',
  as_of_not_missed: 'backdate.error.notMissed',
  as_of_no_schedule: 'backdate.error.noSchedule',
  as_of_already: 'backdate.error.already',
}

/** The token a core refusal starts with (`as_of_future`, …); empty for an error without one. */
export function refusalToken(error: unknown): string {
  if (!error) return ''
  const { message } = parseError(error)
  const separator = message.indexOf(':')
  return (separator < 0 ? message : message.slice(0, separator)).trim()
}

/** The rule has no schedule (manual or trigger only): «Задним числом…» asks once, on the chosen moment. */
export const hasNoSchedule = (error: unknown) => refusalToken(error) === 'as_of_no_schedule'

/** A known refusal of a back-dated run as its text; `null` for any other error (the toast says it). */
export function refusalText(
  error: unknown,
  t: (key: string, named?: Record<string, unknown>) => string,
): string | null {
  const key = REFUSALS[refusalToken(error)]
  if (!key) return null
  const { message } = parseError(error)
  const name = message.slice(message.indexOf(':') + 1).trim()
  // `as_of_already: 2026-11-05 already run` → «За 5 ноября уже записано…»
  return t(key, { name: refusalToken(error) === 'as_of_already' ? formatDayMonth(name.split(' ')[0]) : name })
}

const pad = (value: number) => String(value).padStart(2, '0')

/** A moment as the date-time picker holds it, in the device's zone: `2026-10-01T09:00`. */
export function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The picker's value (`2026-10-01T09:00` or `2026-10-01`) as RFC3339; `null` when it does not read. */
export function localInputToIso(value: string): string | null {
  if (!value) return null
  const date = new Date(value.length === 10 ? `${value}T00:00` : value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** «Задним числом…» opens on the 1st of last month at 09:00 (a rule without a schedule), its day for a repeat. */
export function defaultAsOf(now: Date): string {
  return toLocalInput(new Date(now.getFullYear(), now.getMonth() - 1, 1, 9, 0))
}

/** The missed days are counted from the 1st of the month two months ago: this month and the two before. */
export function defaultFrom(now: Date): string {
  return toLocalInput(new Date(now.getFullYear(), now.getMonth() - 2, 1)).slice(0, 10)
}

/**
 * «Начиная с» of «Задним числом…» (Q88): the earliest missed day when there are missed ones (what «Догнать
 * пропущенные» started from), else the 1st of last month.
 */
export function defaultStart(missed: readonly MissedOccurrence[] | undefined, now: Date): string {
  // A skipped day is listed only when it is the start the user picked (Q123): it never moves the default.
  const missedOnly = missed?.filter((day) => !day.skipped)
  const earliest = missedOnly?.length ? [...missedOnly].sort((left, right) => left.at.localeCompare(right.at))[0] : null
  return earliest ? earliest.date.slice(0, 10) : defaultAsOf(now).slice(0, 10)
}

/** The ids of the runs made, for the undo. */
export const runIdsOf = (reports: RunReport[]) => reports.map((report) => report.run.id)

/**
 * «По расписанию правила: раз в квартал, 5-го: янв, апр, июл, окт» above the list (Q86): the card's «Когда» words, so a
 * wrong month shows before anything is created; `null` for a rule without a schedule.
 */
export function scheduleLine(
  schedule: Schedule | null | undefined,
  workday: WorkdayShift,
  t: (key: string, named?: Record<string, unknown>) => string,
): string | null {
  if (!schedule) return null
  const when = ruleWhenText(schedule, workday, t)
  return t('backdate.scheduleLine', { when: when.charAt(0).toLocaleLowerCase() + when.slice(1) })
}
