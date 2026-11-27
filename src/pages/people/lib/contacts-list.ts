import type { DebtRow } from './people-balances'

/** The list's chips (board 848766): everyone, only those with a debt, the archive. */
export const CONTACT_SHOWS = ['all', 'debt', 'archive'] as const
export type ContactShow = (typeof CONTACT_SHOWS)[number]
/**
 * The board's other chips, «Клиенты · Поставщики · Дозаполнить» (848766, 850008): they go between «С долгом» and
 * «Архив» once contacts carry the company roles and fields (spec `typed-contacts`); hidden until then.
 */
export const PENDING_SHOWS = ['clients', 'suppliers', 'incomplete'] as const

/** «Люди» and «Компании и ИП» (board 848766); exchangers go with the companies, below them. */
export type ContactGroup = 'people' | 'companies'

export interface ContactListRow extends DebtRow {
  kind: ContactKind
  group: string
}

const number = (value: string | null | undefined) => Number(value ?? 0) || 0

/** Whether `text` finds the contact: by its name, group, note or a requisite (its value or label). */
export function contactMatches(contact: Contact, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  const compact = needle.replace(/\s+/g, '')
  const haystack = [
    contact.name,
    contact.group,
    contact.note,
    ...contact.accounts.flatMap((account) => [account.label, account.value]),
  ]
  return haystack.some((field) => {
    const value = field.toLowerCase()
    return value.includes(needle) || value.replace(/\s+/g, '').includes(compact)
  })
}

/** The contacts the chip and the search leave, with their debt in the base currency, by name. */
export function contactRows(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  show: ContactShow,
  text: string,
): ContactListRow[] {
  const byId = new Map(summaries.map((summary) => [summary.contact_id, summary]))
  return contacts
    .filter((contact) => contact.archived === (show === 'archive') && contactMatches(contact, text))
    .map((contact) => {
      const summary = byId.get(contact.id)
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
      }
    })
    .filter((row) => show !== 'debt' || row.receivable !== 0 || row.payable !== 0)
    .sort(
      (left, right) =>
        (left.kind === 'exchanger' ? 1 : 0) - (right.kind === 'exchanger' ? 1 : 0) ||
        left.name.localeCompare(right.name),
    )
}

/** The rows of one card: people, or companies and exchangers. */
export function rowsOfGroup(rows: readonly ContactListRow[], group: ContactGroup): ContactListRow[] {
  return rows.filter((row) => (group === 'people') === (row.kind === 'person'))
}
