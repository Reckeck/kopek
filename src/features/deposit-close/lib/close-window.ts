/**
 * The window the bank returns a closed deposit's money in (board «Close deposit»): «до 10 / 30 / 60 дней» from today,
 * not before «не раньше чем через N дней»; «В срок» — the maturity day and three days after it.
 */
export const WINDOW_DAYS = [10, 30, 60] as const
export type WindowDays = (typeof WINDOW_DAYS)[number]
export const DEFAULT_WINDOW: WindowDays = 30
/** «Не раньше чем через»: the bank never pays back at once. */
export const DEFAULT_NOT_BEFORE = 10
/** A closing «в срок» arrives on the maturity day or within three days. */
export const AT_TERM_SLACK = 3

const pad = (value: number) => String(value).padStart(2, '0')

export function shiftDay(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const at = new Date(Date.UTC(year, month - 1, date + days))
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
}

export function closeWindow(
  today: string,
  early: boolean,
  within: number,
  notBefore: number,
  maturity: string | null,
): { earliest: string; latest: string } {
  if (!early && maturity) return { earliest: maturity, latest: shiftDay(maturity, AT_TERM_SLACK) }
  const latest = shiftDay(today, Math.max(1, within))
  const earliest = shiftDay(today, Math.min(Math.max(0, notBefore), Math.max(1, within)))
  return { earliest, latest }
}

/** v34-q7: a partial withdrawal is above zero and below the balance (all of it is a closing); an i18n key or null. */
export function partError(raw: string, balance: number): string | null {
  const sum = Number(raw)
  if (!raw || !Number.isFinite(sum) || sum <= 0) return 'depositClose.partPositive'
  return sum >= balance ? 'depositClose.partBelow' : null
}
