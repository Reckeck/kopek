import type { DebtRow } from './people-balances'

/**
 * The list's chips (boards 848766, 850008): everyone, those with a debt, the clients and the suppliers (companies with
 * that role), «Дозаполнить» (a client or supplier lacking a required requisite), the archive.
 */
export const CONTACT_SHOWS = ['all', 'debt', 'clients', 'suppliers', 'incomplete', 'archive'] as const
export type ContactShow = (typeof CONTACT_SHOWS)[number]
/** The chips that read a count after their name («Клиенты · 4»). */
export const COUNTED_SHOWS: readonly ContactShow[] = ['clients', 'suppliers', 'incomplete']

/** «Люди» and «Компании и ИП» (board 848766); exchangers go with the companies, below them. */
export type ContactGroup = 'people' | 'companies'

export interface ContactListRow extends DebtRow {
  kind: ContactKind
  group: string
  /** ISO code of a company's country; empty for a person, an exchanger or a company without one. */
  country: string
  taxId: string
  client: boolean
  supplier: boolean
  /** How many required requisites a client or supplier lacks («Дозаполнить»). */
  missing: number
  /** The name of a contact this one looks like (`list_contact_duplicates`), empty when none. */
  lookalike: string
}

/** What the typed-contacts reads add to a row: the company columns and the look-alikes. */
export interface ContactExtras {
  overviews?: readonly ContactOverview[]
  duplicates?: readonly ContactDuplicate[]
}

const number = (value: string | null | undefined) => Number(value ?? 0) || 0

/** Whether `text` finds the contact: by its name, group, note, ИНН / VAT or a requisite (its value or label). */
export function contactMatches(contact: Contact, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  const compact = needle.replace(/\s+/g, '')
  const haystack = [
    contact.name,
    contact.group,
    contact.note,
    contact.company?.requisites.tax_id ?? '',
    ...contact.accounts.flatMap((account) => [account.label, account.value]),
  ]
  return haystack.some((field) => {
    const value = field.toLowerCase()
    return value.includes(needle) || value.replace(/\s+/g, '').includes(compact)
  })
}

/** Whether a row passes a chip. */
export function showsRow(row: ContactListRow, archived: boolean, show: ContactShow): boolean {
  if (archived !== (show === 'archive')) return false
  if (show === 'debt') return row.receivable !== 0 || row.payable !== 0
  if (show === 'clients') return row.client
  if (show === 'suppliers') return row.supplier
  if (show === 'incomplete') return row.missing > 0
  return true
}

/** The look-alike of each contact that has one: the other side's name. */
function lookalikes(contacts: readonly Contact[], duplicates: readonly ContactDuplicate[]): Map<string, string> {
  const names = new Map(contacts.map((contact) => [contact.id, contact.name]))
  const out = new Map<string, string>()
  for (const pair of duplicates) {
    if (!out.has(pair.contact_id)) out.set(pair.contact_id, names.get(pair.other_id) ?? '')
    if (!out.has(pair.other_id)) out.set(pair.other_id, names.get(pair.contact_id) ?? '')
  }
  return out
}

function rowOf(contact: Contact, summary?: ContactSummary, overview?: ContactOverview, lookalike = ''): ContactListRow {
  const receivable = number(summary?.receivable_base)
  const payable = number(summary?.payable_base)
  return {
    id: contact.id,
    name: contact.name,
    kind: contact.kind,
    group: contact.group,
    net: receivable - payable,
    receivable,
    payable,
    due: null,
    note: '',
    missingRate: summary?.missing_rate ?? false,
    country: overview?.country ?? '',
    taxId: overview?.tax_id ?? '',
    client: overview?.client ?? false,
    supplier: overview?.supplier ?? false,
    missing: overview?.missing.length ?? 0,
    lookalike,
  }
}

/** Every contact as a row with its debt and company columns, archived ones too (each with its `archived` flag). */
export function allContactRows(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  extras: ContactExtras = {},
): Array<{ row: ContactListRow; archived: boolean; contact: Contact }> {
  const bySummary = new Map(summaries.map((summary) => [summary.contact_id, summary]))
  const byOverview = new Map((extras.overviews ?? []).map((overview) => [overview.contact_id, overview]))
  const similar = lookalikes(contacts, extras.duplicates ?? [])
  return contacts.map((contact) => ({
    contact,
    archived: contact.archived,
    row: rowOf(contact, bySummary.get(contact.id), byOverview.get(contact.id), similar.get(contact.id)),
  }))
}

/** The contacts the chip and the search leave, with their debt in the base currency, by name (exchangers last). */
export function contactRows(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  show: ContactShow,
  text: string,
  extras: ContactExtras = {},
): ContactListRow[] {
  return allContactRows(contacts, summaries, extras)
    .filter((entry) => contactMatches(entry.contact, text) && showsRow(entry.row, entry.archived, show))
    .map((entry) => entry.row)
    .sort(
      (left, right) =>
        (left.kind === 'exchanger' ? 1 : 0) - (right.kind === 'exchanger' ? 1 : 0) ||
        left.name.localeCompare(right.name),
    )
}

/** How many live contacts each counted chip would show («Клиенты · 4»). */
export function showCounts(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  extras: ContactExtras,
): Partial<Record<ContactShow, number>> {
  const all = allContactRows(contacts, summaries, extras)
  return Object.fromEntries(
    COUNTED_SHOWS.map((show) => [show, all.filter((entry) => showsRow(entry.row, entry.archived, show)).length]),
  )
}

/** The rows of one card: people, or companies and exchangers. */
export function rowsOfGroup(rows: readonly ContactListRow[], group: ContactGroup): ContactListRow[] {
  return rows.filter((row) => (group === 'people') === (row.kind === 'person'))
}
