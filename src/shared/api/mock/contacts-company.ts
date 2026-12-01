/**
 * Browser mock of typed contacts (spec «Typed contacts»): the company profile a draft gives a
 * contact with the dated requisites history, «Дозаполнить», the filtered list, duplicates and
 * the fields of a country set. Mirrors `kopek_household::requisites`; the checks are a light
 * subset (ИНН checksum, VAT prefix, IBAN shape) — the real ones are in Rust.
 */

const EU = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ')

export function mockRequisiteSet(country: string): RequisiteSet {
  const code = country.trim().toUpperCase()
  if (code === 'RU' || code === 'KZ' || code === 'BY' || code === 'GE' || code === 'RS') {
    return code.toLowerCase() as RequisiteSet
  }
  return EU.includes(code) ? 'eu' : 'other'
}

const ASKED: Record<RequisiteSet, RequisiteField[]> = {
  ru: ['country', 'tax_id', 'kpp', 'registration_number', 'legal_address', 'account', 'bic', 'correspondent_account'],
  kz: ['country', 'tax_id', 'legal_address', 'account', 'bic', 'beneficiary_code'],
  by: ['country', 'tax_id', 'legal_address', 'iban', 'bic'],
  ge: ['country', 'tax_id', 'legal_address', 'iban', 'swift'],
  rs: ['country', 'tax_id', 'registration_number', 'legal_address', 'account', 'iban', 'swift'],
  eu: ['country', 'tax_id', 'registration_number', 'legal_address', 'iban', 'swift'],
  other: ['country', 'tax_id', 'legal_address', 'account', 'swift'],
}
const REQUIRED: Record<RequisiteSet, RequisiteField[]> = {
  ru: ['country', 'tax_id', 'registration_number', 'legal_address'],
  kz: ['country', 'tax_id', 'legal_address'],
  by: ['country', 'tax_id', 'legal_address'],
  ge: ['country', 'tax_id', 'legal_address'],
  rs: ['country', 'tax_id', 'registration_number', 'legal_address'],
  eu: ['country', 'tax_id', 'legal_address'],
  other: ['country', 'legal_address'],
}
/** The bank details: required of a client too since 27.11 (`bank_fields`). */
const SUPPLIER: Record<RequisiteSet, RequisiteField[]> = {
  ru: ['account', 'bic'],
  kz: ['account', 'bic', 'beneficiary_code'],
  by: ['iban', 'bic'],
  ge: ['iban', 'swift'],
  rs: ['account'],
  eu: ['iban', 'swift'],
  other: ['account', 'swift'],
}

export function mockFieldSet(country: string): RequisiteFieldSet {
  const set = mockRequisiteSet(country)
  return {
    country: country.trim().toUpperCase(),
    set,
    fields: ASKED[set].map((field) => ({
      field,
      required: REQUIRED[set].includes(field) || SUPPLIER[set].includes(field) || (set === 'ru' && field === 'kpp'),
      supplier_required: SUPPLIER[set].includes(field),
    })),
  }
}

function fieldValue(requisites: CompanyRequisites, field: RequisiteField): string {
  if (field in requisites) return String(requisites[field as keyof CompanyRequisites] ?? '')
  return String(requisites.bank[field as keyof BankRequisites] ?? '')
}

export function mockProfileMissing(profile: CompanyProfile | CompanyDraft): RequisiteField[] {
  if (!profile.client && !profile.supplier) return []
  const set = mockRequisiteSet(profile.requisites.country)
  const wanted = [...REQUIRED[set]]
  if (set === 'ru' && profile.requisites.tax_id.length !== 12) wanted.splice(2, 0, 'kpp')
  wanted.push(...SUPPLIER[set])
  return wanted.filter((field) => !fieldValue(profile.requisites, field).trim())
}

export function mockContactMissing(contact: Contact): RequisiteField[] {
  return contact.kind === 'company' && contact.company ? mockProfileMissing(contact.company) : []
}

function innOk(value: string): boolean {
  const digits = [...value].map(Number)
  const control = (weights: number[]) =>
    (weights.reduce((sum, weight, index) => sum + weight * digits[index], 0) % 11) % 10
  if (digits.length === 10) return control([2, 4, 10, 3, 5, 9, 4, 6, 8]) === digits[9]
  return (
    control([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === digits[10] &&
    control([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === digits[11]
  )
}

/** A light subset of `requisite_problems`: enough for the forms to show errors in the browser. */
export function mockProblems(requisites: CompanyRequisites): RequisiteViolation[] {
  const problems: RequisiteViolation[] = []
  const tax = requisites.tax_id
  const set = mockRequisiteSet(requisites.country)
  if (set === 'ru' && tax) {
    if (!/^(\d{10}|\d{12})$/.test(tax)) problems.push({ field: 'tax_id', problem: 'format' })
    else if (!innOk(tax)) problems.push({ field: 'tax_id', problem: 'checksum' })
  }
  if (set === 'eu' && tax) {
    const prefix = requisites.country === 'GR' ? 'EL' : requisites.country
    if (!/^[A-Z]{2}[0-9A-Z]{2,13}$/.test(tax)) problems.push({ field: 'tax_id', problem: 'format' })
    else if (!tax.startsWith(prefix)) problems.push({ field: 'tax_id', problem: 'mismatch' })
  }
  if (requisites.bank.iban && !/^[A-Z]{2}\d{2}[0-9A-Z]{11,30}$/.test(requisites.bank.iban)) {
    problems.push({ field: 'iban', problem: 'format' })
  }
  return problems
}

function squeeze(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase()
}

function normalized(requisites: CompanyRequisites): CompanyRequisites {
  const bank = requisites.bank
  return {
    ...requisites,
    country: squeeze(requisites.country),
    tax_id: squeeze(requisites.tax_id),
    kpp: squeeze(requisites.kpp),
    legal_address: requisites.legal_address.trim(),
    bank: {
      ...bank,
      account: squeeze(bank.account),
      iban: squeeze(bank.iban),
      bic: squeeze(bank.bic),
      swift: squeeze(bank.swift),
    },
  }
}

const isBlank = (requisites: CompanyRequisites) =>
  !Object.values({ ...requisites, ...requisites.bank, bank: '' }).some(Boolean)

/** The profile a draft gives a contact: like `plan_company` (a change becomes a dated version). */
export function mockPlanCompany(
  stored: Contact | null,
  kind: ContactKind,
  name: string,
  draft: CompanyDraft | undefined,
): CompanyProfile | undefined {
  const kept = stored?.company ?? undefined
  if (!draft || kind !== 'company') return kept
  const requisites = normalized(draft.requisites)
  const problem = mockProblems(requisites)[0]
  if (problem) throw { code: `REQUISITE_${problem.problem.toUpperCase()}`, message: `${problem.field}: refused` }
  const base = { ...draft, requisites, history: kept?.history ?? [], requisites_from: kept?.requisites_from ?? null }
  delete (base as { changes_from?: unknown }).changes_from
  const from = draft.changes_from || new Date().toISOString().slice(0, 10)
  if (!stored || !kept || isBlank(kept.requisites)) {
    return { ...base, requisites_from: stored ? (kept?.requisites_from ?? null) : (draft.changes_from ?? null) }
  }
  const unchanged = stored.name === name && JSON.stringify(kept.requisites) === JSON.stringify(requisites)
  if (unchanged) return { ...base, requisites: kept.requisites }
  if (kept.requisites_from && from < kept.requisites_from) {
    throw { code: 'REQUISITE_DATE', message: 'requisites_from: before the current requisites' }
  }
  if (kept.requisites_from === from) return base
  const old: RequisitesVersion = {
    valid_from: kept.requisites_from ?? null,
    name: stored.name,
    requisites: kept.requisites,
    replaced_at: new Date().toISOString(),
  }
  return { ...base, history: [...base.history, old], requisites_from: from }
}

export function mockOverviews(contacts: Contact[], filter: ContactFilter): ContactOverview[] {
  return contacts
    .filter((contact) => filter.include_archived || !contact.archived)
    .filter((contact) => !filter.kind || contact.kind === filter.kind)
    .map((contact) => {
      const company = contact.kind === 'company' ? contact.company : undefined
      return {
        contact_id: contact.id,
        name: contact.name,
        kind: contact.kind,
        group: contact.group,
        archived: contact.archived,
        country: company?.requisites.country ?? '',
        tax_id: company?.requisites.tax_id ?? '',
        client: Boolean(company?.client),
        supplier: Boolean(company?.supplier),
        missing: mockContactMissing(contact),
      }
    })
    .filter((row) => !filter.role || row[filter.role])
    .filter((row) => !filter.missing_only || row.missing.length > 0)
}

const FORMS = new Set([
  'ооо',
  'оао',
  'зао',
  'пао',
  'ао',
  'ип',
  'тоо',
  'gmbh',
  'ag',
  'kg',
  'llc',
  'ltd',
  'inc',
  'sa',
  'srl',
])

export function mockNameKey(name: string): string {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !FORMS.has(word))
    .join(' ')
}

export function mockDuplicates(contacts: Contact[]): ContactDuplicate[] {
  const active = contacts.filter((contact) => !contact.archived)
  const out: ContactDuplicate[] = []
  const taxOf = (contact: Contact) => (contact.kind === 'company' ? (contact.company?.requisites.tax_id ?? '') : '')
  active.forEach((first, index) => {
    for (const second of active.slice(index + 1)) {
      if (first.not_duplicates?.includes(second.id) || second.not_duplicates?.includes(first.id)) continue
      const sameTax = taxOf(first) !== '' && taxOf(first) === taxOf(second)
      const sameName = mockNameKey(first.name) !== '' && mockNameKey(first.name) === mockNameKey(second.name)
      if (sameTax || sameName) {
        out.push({ contact_id: first.id, other_id: second.id, reason: sameTax ? 'same_tax_id' : 'similar_name' })
      }
    }
  })
  return out
}

export function mockRequisitesAt(contact: Contact, date: string): RequisitesSnapshot | null {
  const profile = contact.company
  if (!profile) return null
  const versions: RequisitesSnapshot[] = [
    ...profile.history.map((version) => ({ ...version, valid_until: null, current: false })),
    {
      name: contact.name,
      requisites: profile.requisites,
      valid_from: profile.requisites_from ?? null,
      valid_until: null,
      current: true,
    },
  ]
  versions.forEach((version, index) => {
    const next = versions[index + 1]?.valid_from
    if (next) version.valid_until = new Date(Date.parse(next) - 86_400_000).toISOString().slice(0, 10)
  })
  return [...versions].reverse().find((version) => !version.valid_from || version.valid_from <= date) ?? null
}
