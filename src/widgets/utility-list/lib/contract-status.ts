export type ContractStatus = 'ok' | 'soon' | 'expired'

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days from `today` to `date` (both `YYYY-MM-DD`); negative once it has passed. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)
}

/** The tone of «договор до»: expired after its last day, `soon` inside the reminder window, else `ok`; `null` without a term. */
export function contractStatus(contractTo: string | null, remindDays: number, today: string): ContractStatus | null {
  if (!contractTo) return null
  const left = daysUntil(contractTo, today)
  if (left < 0) return 'expired'
  return left <= remindDays ? 'soon' : 'ok'
}

/** The name offered for the rent's company: the home's own name, tidied. */
export const companyNameOf = (homeName: string): string => homeName.trim()
