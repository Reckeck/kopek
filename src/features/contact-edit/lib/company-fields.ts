// check-ui-ignore intl-cache: region DisplayNames are cached per locale right here (`namers`)
/**
 * The company part of the contact editor (boards 859394…860282): the countries of the picker, the label of a requisite
 * field in its country set, reading and writing a field of the requisites, and the form of a profile.
 */

/** The picker's countries (board 859633): the six sets first, then the EU, then a few others; search finds the rest. */
export const PICKER_COUNTRIES = [
  'RU',
  'KZ',
  'BY',
  'GE',
  'RS',
  'DE',
  'US',
  ...'AT BE BG CY CZ DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '),
  ...'GB CH AE TR AM UZ KG CN IL TH'.split(' '),
] as const

const EU = new Set('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '))

/** The set a country's requisites follow (mirrors `requisite_set`). */
export function setOf(country: string): RequisiteSet {
  const code = country.trim().toUpperCase()
  if (['RU', 'KZ', 'BY', 'GE', 'RS'].includes(code)) return code.toLowerCase() as RequisiteSet
  return EU.has(code) ? 'eu' : 'other'
}

/** `Intl.DisplayNames` is costly to build; one per locale is enough. */
const namers = new Map<string, Intl.DisplayNames | null>()

/** A country's name in the UI language («Германия»); the code itself when the browser does not know it. */
export function countryName(code: string, locale: string): string {
  if (!code) return ''
  if (!namers.has(locale)) {
    try {
      namers.set(locale, new Intl.DisplayNames([locale], { type: 'region' }))
    } catch {
      namers.set(locale, null)
    }
  }
  try {
    return namers.get(locale)?.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

/** Fields whose name depends on the set («ИНН», «VAT ID», «БИН / ИИН»): the key gets the set after an underscore. */
const BY_SET: Partial<Record<RequisiteField, readonly RequisiteSet[]>> = {
  tax_id: ['ru', 'kz', 'by', 'ge', 'rs', 'eu', 'other'],
  registration_number: ['ru', 'rs', 'eu'],
  account: ['ru', 'kz', 'rs', 'other'],
}

/** The locale key of a field's label in a set: `companyFields.field.tax_id_eu` → «VAT ID». */
export function requisiteLabelKey(field: RequisiteField, set: RequisiteSet): string {
  return BY_SET[field]?.includes(set) ? `companyFields.field.${field}_${set}` : `companyFields.field.${field}`
}

const BANK_FIELDS = new Set<string>(['account', 'iban', 'bic', 'swift', 'correspondent_account', 'beneficiary_code'])

/** The value of a requisite field (bank ones live in `bank`). */
export function fieldValue(requisites: CompanyRequisites, field: RequisiteField): string {
  if (BANK_FIELDS.has(field)) return String(requisites.bank[field as keyof BankRequisites] ?? '')
  return String(requisites[field as keyof CompanyRequisites] ?? '')
}

/** The requisites with one field set. */
export function withField(requisites: CompanyRequisites, field: RequisiteField, value: string): CompanyRequisites {
  if (BANK_FIELDS.has(field)) return { ...requisites, bank: { ...requisites.bank, [field]: value } }
  return { ...requisites, [field]: value }
}

const blankBank = (): BankRequisites => ({
  bank_name: '',
  account: '',
  iban: '',
  bic: '',
  swift: '',
  correspondent_account: '',
  beneficiary_code: '',
  correspondent_bank: '',
})

export const blankRequisites = (country = 'RU'): CompanyRequisites => ({
  country,
  tax_id: '',
  kpp: '',
  registration_number: '',
  legal_address: '',
  bank: blankBank(),
  signer: '',
  basis: '',
})

const isBlank = (requisites: CompanyRequisites) =>
  !Object.entries({ ...requisites, ...requisites.bank, bank: '' }).some(([key, value]) => key !== 'country' && value)

/** Today as `YYYY-MM-DD` in the local calendar. */
export function today(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * The company form of a contact. A new company starts in Russia (board 859389: «Россия выбрана по умолчанию»); an
 * edit of filled requisites starts its «действует с» at today (owner 27.11: editable, may be cleared).
 */
export function companyDraftOf(profile: CompanyProfile | null | undefined, now = new Date()): CompanyDraft {
  const requisites = profile ? structuredClone(profile.requisites) : blankRequisites()
  if (!requisites.country) requisites.country = 'RU'
  return {
    client: profile?.client ?? false,
    supplier: profile?.supplier ?? false,
    requisites,
    changes_from: profile && !isBlank(profile.requisites) ? today(now) : undefined,
    contact_person: profile?.contact_person ?? '',
    docs_email: profile?.docs_email ?? '',
    defaults: profile ? { ...profile.defaults } : { language: '', currency: null, payment_days: null, template: '' },
  }
}

/** Whether a stored profile has any requisites (then a change asks «действует с»). */
export function hasRequisites(profile: CompanyProfile | null | undefined): boolean {
  return Boolean(profile && !isBlank(profile.requisites))
}
