/** How the contact picker splits its list: people, then companies and ИП, then exchangers (the kinds contacts have). */
export const PICK_KINDS: readonly ContactKind[] = ['person', 'company', 'exchanger']

/** «Недавние» on top of the picker: the contacts with the latest operations, at most this many. */
const RECENT_LIMIT = 3

export interface ContactPickGroup {
  kind: ContactKind
  contacts: Contact[]
}

/** Whether the typed text finds the contact by its name. */
function matches(contact: Contact, needle: string): boolean {
  return !needle || contact.name.toLowerCase().includes(needle)
}

/**
 * The picker's sections: the live contacts (an archived one only while it is the picked `current`) that the search
 * leaves, by kind and then by name; empty kinds are left out.
 */
export function contactPickGroups(contacts: readonly Contact[], search: string, current = ''): ContactPickGroup[] {
  const needle = search.trim().toLowerCase()
  const shown = contacts.filter((contact) => (!contact.archived || contact.id === current) && matches(contact, needle))
  return PICK_KINDS.map((kind) => ({
    kind,
    contacts: shown
      .filter((contact) => contact.kind === kind)
      .sort((left, right) => left.name.localeCompare(right.name)),
  })).filter((group) => group.contacts.length > 0)
}

/** «Недавние»: the live contacts with the latest operations, newest first; none while searching. */
export function recentContacts(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  search: string,
): Contact[] {
  if (search.trim()) return []
  const byId = new Map(contacts.filter((contact) => !contact.archived).map((contact) => [contact.id, contact]))
  return summaries
    .filter((summary) => summary.last_tx_at && byId.has(summary.contact_id))
    .sort((left, right) => String(right.last_tx_at).localeCompare(String(left.last_tx_at)))
    .slice(0, RECENT_LIMIT)
    .map((summary) => byId.get(summary.contact_id) as Contact)
}
