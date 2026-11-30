/**
 * «Импорт контактов» (T149): people and companies from a vCard file (a phone's address book) or a CSV table.
 * Each card becomes a draft for `create_contact`; a company (an `ORG` or a tax id) gets the company form.
 */
import { companyDraftOf } from './company-fields'
import { requisiteFrom } from './contact-draft'

export interface ImportedContact {
  name: string
  company: boolean
  taxId: string
  country: string
  phones: string[]
  email: string
  note: string
}

const blank = (): ImportedContact => ({
  name: '',
  company: false,
  taxId: '',
  country: '',
  phones: [],
  email: '',
  note: '',
})

/** vCard escapes (`\,` `\;` `\n`) back to text. */
const unescapeVcard = (value: string) =>
  value
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .trim()

/** vCard 2.1 / 3.0 / 4.0: one contact per `BEGIN:VCARD … END:VCARD`, folded lines joined. */
export function parseVcard(text: string): ImportedContact[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
  const contacts: ImportedContact[] = []
  let current: ImportedContact | null = null
  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const property = (line.slice(0, colon).split(';')[0] ?? '').toUpperCase().replace(/^ITEM\d+\./, '')
    const value = line.slice(colon + 1)
    if (property === 'BEGIN' && value.toUpperCase() === 'VCARD') current = blank()
    else if (property === 'END' && current) {
      if (current.name) contacts.push(current)
      current = null
    } else if (current) {
      if (property === 'FN') current.name = unescapeVcard(value)
      else if (property === 'N' && !current.name)
        current.name = value.split(';').slice(0, 2).reverse().map(unescapeVcard).filter(Boolean).join(' ')
      else if (property === 'ORG') {
        const org = unescapeVcard(value.split(';')[0] ?? '')
        if (org && !current.name) current.name = org
        if (org) current.company = current.name === org
      } else if (property === 'TEL') current.phones.push(value.trim())
      else if (property === 'EMAIL' && !current.email) current.email = value.trim()
      else if (property === 'NOTE') current.note = unescapeVcard(value)
    }
  }
  return contacts
}

/** One CSV line into cells: `,` or `;`, quotes with `""` inside. */
function cells(line: string, separator: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (let at = 0; at < line.length; at++) {
    const char = line[at]
    if (quoted) {
      if (char === '"' && line[at + 1] === '"') {
        cell += '"'
        at++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"') quoted = true
    else if (char === separator) {
      out.push(cell.trim())
      cell = ''
    } else cell += char
  }
  out.push(cell.trim())
  return out
}

/** The header names a CSV column may go by (Google / Outlook exports, the app's own words). */
const COLUMNS: Record<keyof Omit<ImportedContact, 'company' | 'phones'> | 'phone' | 'org', string[]> = {
  name: ['name', 'имя', 'full name', 'название', 'display name'],
  org: ['organization', 'company', 'organization 1 - name', 'организация', 'компания'],
  taxId: ['tax id', 'inn', 'инн', 'vat', 'vat id', 'tin'],
  country: ['country', 'страна'],
  phone: ['phone', 'телефон', 'phone 1 - value', 'mobile phone'],
  email: ['email', 'e-mail', 'почта', 'e-mail 1 - value', 'e-mail address'],
  note: ['note', 'notes', 'заметка', 'комментарий'],
}

/** A CSV with a header row; a row without a name or an organization is skipped. */
export function parseCsv(text: string): ImportedContact[] {
  const rows = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => line.trim())
  const header = rows[0]
  if (!header) return []
  const separator = (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ';' : ','
  const names = cells(header, separator).map((name) => name.toLowerCase())
  const column = (key: keyof typeof COLUMNS) => names.findIndex((name) => COLUMNS[key].includes(name))
  const index = Object.fromEntries(Object.keys(COLUMNS).map((key) => [key, column(key as keyof typeof COLUMNS)]))
  return rows.slice(1).flatMap((row) => {
    const values = cells(row, separator)
    const read = (key: string) => (index[key] !== undefined && index[key] >= 0 ? (values[index[key]] ?? '') : '')
    const org = read('org')
    const name = read('name') || org
    if (!name) return []
    const taxId = read('taxId')
    return [
      {
        name,
        company: Boolean(taxId) || (Boolean(org) && org === name),
        taxId,
        country: read('country').toUpperCase(),
        phones: read('phone') ? [read('phone')] : [],
        email: read('email'),
        note: read('note'),
      },
    ]
  })
}

/** vCard by its first line, CSV otherwise. */
export const parseContacts = (text: string): ImportedContact[] =>
  /^\s*BEGIN:VCARD/i.test(text) ? parseVcard(text) : parseCsv(text)

/** What `create_contact` takes for one imported card. */
export function importedDraft(contact: ImportedContact): ContactDraft {
  const accounts = contact.phones.map((phone) => requisiteFrom(phone))
  const base = { name: contact.name, note: contact.note, group: '', accounts }
  if (!contact.company) {
    const note = [contact.note, contact.email].filter(Boolean).join('\n')
    return { ...base, note, kind: 'person', person: {} }
  }
  const company = companyDraftOf(null)
  company.requisites.tax_id = contact.taxId
  if (contact.country.length === 2) company.requisites.country = contact.country
  company.docs_email = contact.email
  company.changes_from = undefined
  return { ...base, kind: 'company', company }
}

/** Cards whose name is already a contact are left out: an import twice adds nothing. */
export const newOnes = (imported: ImportedContact[], existing: readonly { name: string }[]) => {
  const taken = new Set(existing.map((contact) => contact.name.trim().toLowerCase()))
  return imported.filter((contact) => !taken.has(contact.name.trim().toLowerCase()))
}
