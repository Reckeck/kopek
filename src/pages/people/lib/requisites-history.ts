import { dateFormat } from '@/shared/lib/format'

/** One version of a company's requisites on «История реквизитов» (board 861206 / 1016299), newest first. */
export interface RequisitesEntry {
  /** `YYYY-MM-DD` it took effect; `null` = from the start. */
  from: string | null
  /** The last day it was in effect; `null` for the current one. */
  until: string | null
  /** The day the next version took effect (`until` + 1); `null` for the current one. */
  nextFrom: string | null
  current: boolean
  name: string
  requisites: CompanyRequisites
  /** The fields that differ from its neighbour (the older one for the current version, the newer one otherwise). */
  changed: Array<{ field: keyof CompanyRequisites | keyof BankRequisites; value: string }>
}

const FIELDS = ['legal_address', 'kpp', 'tax_id', 'registration_number', 'signer', 'basis'] as const
const BANK = ['account', 'iban', 'bic', 'swift', 'bank_name'] as const

function differences(own: CompanyRequisites, other: CompanyRequisites | undefined): RequisitesEntry['changed'] {
  if (!other) return []
  return [
    ...FIELDS.filter((field) => own[field] !== other[field]).map((field) => ({ field, value: own[field] })),
    ...BANK.filter((field) => own.bank[field] !== other.bank[field]).map((field) => ({
      field,
      value: own.bank[field],
    })),
  ]
}

/** The day before `day` (`YYYY-MM-DD`). */
export function dayBefore(day: string): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

/** Every version of the profile, newest first, with its span and what it changed. */
export function requisitesHistory(name: string, profile: CompanyProfile): RequisitesEntry[] {
  const versions = [
    ...profile.history.map((version) => ({
      from: version.valid_from ?? null,
      name: version.name,
      requisites: version.requisites,
    })),
    { from: profile.requisites_from ?? null, name, requisites: profile.requisites },
  ]
  return versions
    .map((version, index) => {
      const next = versions[index + 1]
      const neighbour = next ? next.requisites : versions[index - 1]?.requisites
      return {
        ...version,
        until: next?.from ? dayBefore(next.from) : null,
        nextFrom: next?.from ?? null,
        current: !next,
        changed: differences(version.requisites, neighbour),
      }
    })
    .reverse()
}

/** «3 ноября 2026» (without the Russian «г.», as the boards write it). */
export function longDay(day: string, locale: string): string {
  return dateFormat({ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }, locale)
    .format(new Date(`${day}T12:00:00Z`))
    .replace(/\s*г\.$/, '')
}
