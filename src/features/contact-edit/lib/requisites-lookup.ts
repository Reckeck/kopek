/** «Заполнить по ИНН / VAT ID» (T150, ADR 08 §7): which registry a set asks, and how its answer fills the form. */

/** RU companies ask EGRUL by ИНН; EU ones VIES by VAT ID; other sets have no lookup. */
export function registryOf(set: RequisiteSet): RegistrySource | null {
  if (set === 'ru') return 'egrul'
  if (set === 'eu') return 'vies'
  return null
}

/** A VAT ID typed without its country gets the form's country in front (Greece is `EL` in VIES). */
export function lookupNumber(source: RegistrySource, taxId: string, country: string): string {
  const number = taxId.replace(/\s/g, '').toUpperCase()
  if (source !== 'vies' || /^[A-Z]{2}/.test(number)) return number
  return `${country === 'GR' ? 'EL' : country.toUpperCase()}${number}`
}

/** The found values over the form's ones; an empty one keeps what the user typed. The bank is never touched. */
export function filledRequisites(current: CompanyRequisites, found: CompanyRequisites): CompanyRequisites {
  const keep = (key: Exclude<keyof CompanyRequisites, 'bank'>) => found[key] || current[key]
  return {
    ...current,
    country: keep('country'),
    tax_id: keep('tax_id'),
    kpp: keep('kpp'),
    registration_number: keep('registration_number'),
    legal_address: keep('legal_address'),
    signer: keep('signer'),
    basis: keep('basis'),
  }
}

/** The line under the button for a failed lookup, by the backend's code and reason. */
export function lookupErrorKey(error: { code: string; message: string }): string {
  if (error.code === 'NETWORK' && error.message.includes('offline')) return 'requisitesLookup.offline'
  if (error.code === 'NETWORK' && error.message.includes('captcha')) return 'requisitesLookup.captcha'
  if (error.code === 'MISSING') return 'requisitesLookup.notFound'
  if (error.code === 'INVALID_INPUT') return 'requisitesLookup.badNumber'
  return 'requisitesLookup.unavailable'
}
