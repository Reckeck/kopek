import { describe, expect, it } from 'vitest'

import { contactPickGroups, recentContacts } from './contact-groups'

const contact = (id: string, name: string, kind: ContactKind, archived = false): Contact => ({
  id,
  name,
  kind,
  accounts: [],
  note: '',
  archived,
  created_at: '2026-11-01T00:00:00Z',
  group: '',
})
const summary = (id: string, last: string | null): ContactSummary => ({
  contact_id: id,
  tx_count: last ? 1 : 0,
  last_tx_at: last,
  last_amount: null,
  last_asset: null,
  receivable_base: '0',
  payable_base: '0',
  missing_rate: false,
})

const CONTACTS = [
  contact('oleg', 'Олег', 'person'),
  contact('anya', 'Аня', 'person'),
  contact('ashot', 'Ашот', 'exchanger'),
  contact('romashka', 'ООО «Ромашка»', 'company'),
  contact('old', 'Старый', 'person', true),
]

describe('contactPickGroups', () => {
  it('splits people, companies and exchangers, each by name, without the archive', () => {
    expect(
      contactPickGroups(CONTACTS, '').map((group) => [group.kind, group.contacts.map((entry) => entry.id)]),
    ).toEqual([
      ['person', ['anya', 'oleg']],
      ['company', ['romashka']],
      ['exchanger', ['ashot']],
    ])
  })

  it('keeps an archived contact while it is the picked one, and drops kinds the search empties', () => {
    expect(contactPickGroups(CONTACTS, 'стар', 'old')).toEqual([{ kind: 'person', contacts: [CONTACTS[4]] }])
  })
})

describe('recentContacts', () => {
  const summaries = [
    summary('oleg', '2026-11-20'),
    summary('ashot', '2026-11-26'),
    summary('anya', null),
    summary('old', '2026-11-27'),
  ]

  it('lists the live contacts with the latest operations first', () => {
    expect(recentContacts(CONTACTS, summaries, '').map((entry) => entry.id)).toEqual(['ashot', 'oleg'])
  })

  it('is empty while searching', () => {
    expect(recentContacts(CONTACTS, summaries, 'о')).toEqual([])
  })
})
