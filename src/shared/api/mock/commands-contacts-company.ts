/** Commands: typed contacts (check, filtered list, duplicates, requisites on a day, country fields). */

import { resolve } from './core'
import type { MockCommands } from './core'
import {
  mockDuplicates,
  mockFieldSet,
  mockOverviews,
  mockProblems,
  mockProfileMissing,
  mockRequisitesAt,
} from './contacts-company'
import { mockContacts } from './ledger'

function contactOf(id: string): Contact {
  const contact = mockContacts.find((entry) => entry.id === id)
  if (!contact) throw { code: 'MISSING', message: `contact ${id}` }
  return contact
}

export const contactsCompanyCommands: MockCommands = {
  check_contact: ({ args }) => {
    const draft = args?.input as ContactDraft
    const company = draft.kind === 'company' ? draft.company : undefined
    const check: ContactCheck = company
      ? { problems: mockProblems(company.requisites), missing: mockProfileMissing(company) }
      : { problems: [], missing: [] }
    return resolve(check)
  },
  list_contact_overviews: ({ args }) => resolve(mockOverviews(mockContacts, (args?.input ?? {}) as ContactFilter)),
  list_contact_duplicates: (_call) => resolve(mockDuplicates(mockContacts)),
  dismiss_contact_duplicate: ({ args }) => {
    const input = args?.input as DismissContactDuplicateInput
    if (input.contact_id === input.other_id)
      throw { code: 'INVALID_INPUT', message: 'a contact is not its own duplicate' }
    const pair: Array<[Contact, string]> = [
      [contactOf(input.contact_id), input.other_id],
      [contactOf(input.other_id), input.contact_id],
    ]
    for (const [contact, other] of pair) {
      const known = contact.not_duplicates ?? []
      if (!known.includes(other)) contact.not_duplicates = [...known, other]
    }
    return resolve(null)
  },
  get_contact_requisites_at: ({ args }) => {
    const input = args?.input as ContactRequisitesAtInput
    return resolve(mockRequisitesAt(contactOf(input.contact_id), input.date))
  },
  get_requisite_fields: ({ args }) => resolve(mockFieldSet(String(args?.country ?? ''))),
}
