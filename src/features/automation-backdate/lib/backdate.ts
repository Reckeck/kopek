import { parseError } from '@/shared/api/ipc'

/** The refusals the core words with a token first (`usecases::workflow::backdate`), and their texts. */
const REFUSALS: Record<string, string> = {
  as_of_future: 'backdate.error.future',
  as_of_before_account: 'backdate.error.beforeAccount',
  as_of_not_missed: 'backdate.error.notMissed',
  as_of_no_schedule: 'backdate.error.noSchedule',
}

/** A known refusal of a back-dated run as its text; `null` for any other error (the toast says it). */
export function refusalText(
  error: unknown,
  t: (key: string, named?: Record<string, unknown>) => string,
): string | null {
  if (!error) return null
  const { message } = parseError(error)
  const separator = message.indexOf(':')
  const token = separator < 0 ? message : message.slice(0, separator)
  const key = REFUSALS[token.trim()]
  return key ? t(key, { name: message.slice(separator + 1).trim() }) : null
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

/** «Запустить задним числом…» opens on the 1st of last month at 09:00: the usual payday to catch. */
export function defaultAsOf(now: Date): string {
  return toLocalInput(new Date(now.getFullYear(), now.getMonth() - 1, 1, 9, 0))
}

/** «Догнать пропущенные» looks back from the 1st of the month two months ago: this month and the two before. */
export function defaultFrom(now: Date): string {
  return toLocalInput(new Date(now.getFullYear(), now.getMonth() - 2, 1)).slice(0, 10)
}

/** The ids of the runs made, for the undo. */
export const runIdsOf = (reports: RunReport[]) => reports.map((report) => report.run.id)
